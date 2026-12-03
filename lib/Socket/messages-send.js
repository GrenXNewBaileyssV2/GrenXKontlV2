import NodeCache from '@cacheable/node-cache';
import { Boom } from '@hapi/boom';
import { proto } from '../../WAProto/index.js';
import { DEFAULT_CACHE_TTLS, WA_DEFAULT_EPHEMERAL } from '../Defaults/index.js';
import {
    aggregateMessageKeysNotFromMe,
    assertMediaContent,
    assertMeId,
    bindWaitForEvent,
    decryptMediaRetryData,
    DEF_MEDIA_HOST,
    encodeNewsletterMessage,
    encodeSignedDeviceIdentity,
    encodeWAMessage,
    encryptMediaRetryRequest,
    extractDeviceJids,
    generateMessageIDV2,
    generateIOSMessageID,
    generateParticipantHashV2,
    generateWAMessage,
    generateWAMessageFromContent,
    generateWAMessageContent,
    normalizeMessageContent,
    extractMessageContent,
    getContentType,
    prepareWAMessageMedia,
    getStatusCodeForMediaRetry,
    getUrlFromDirectPath,
    getWAUploadToServer,
    MessageRetryManager,
    parseAndInjectE2ESessions,
    unixTimestampSeconds,
    setBotMessageSecret
} from '../Utils/index.js';
import { getUrlInfo } from '../Utils/link-preview.js';
import { makeKeyedMutex, makeMutex } from '../Utils/make-mutex.js';
import { getMessageReportingToken, shouldIncludeReportingToken } from '../Utils/reporting-utils.js';
import {
    buildMergedTcTokenIndexWrite,
    isTcTokenExpired,
    resolveIssuanceJid,
    resolveTcTokenJid,
    shouldSendNewTcToken,
    storeTcTokensFromIqResult
} from '../Utils/tc-token-utils.js';
import {
    areJidsSameUser,
    getBinaryNodeChild,
    getBinaryNodeChildren,
    isHostedLidUser,
    isHostedPnUser,
    isJidBot,
    isJidGroup,
    isJidMetaAI,
    isJidNewsletter,
    isLidUser,
    isPnUser,
    jidDecode,
    jidEncode,
    jidNormalizedUser,
    PSA_WID,
    S_WHATSAPP_NET,
    getAdditionalNode,
    getBinaryNodeFilter,
    getBinaryFilteredBizBot,
    isInteropUser
} from '../WABinary/index.js';
import { USyncQuery, USyncUser } from '../WAUSync/index.js';
import { makeUsernameSocket } from './username.js';
import imup from './luxu.js';
import * as Utils_1 from '../Utils/index.js';
import { randomBytes, createHmac } from 'crypto';
import { buildRichMessageContent } from '../Utils/rich-message.js';
import { selectGroupMemberJids } from '../Utils/member-targets.js';

const MEMBER_LABEL_MAX_LENGTH = 30;

// === FALLBACK UNTUK SIMBOL YANG MUNGKIN TIDAK ADA DI GRENX ===
const safeGenerateMessageID = (userId) => {
    try {
        return generateMessageIDV2(userId);
    } catch {
        return `${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    }
};

const safeGetBinaryNodeFilter = (nodes) => {
    if (typeof getBinaryNodeFilter === 'function') {
        return getBinaryNodeFilter(nodes);
    }
    return Array.isArray(nodes) && nodes.some(n => n?.tag === 'biz' || n?.tag === 'meta');
};

const safeGetBinaryFilteredBizBot = (nodes) => {
    if (typeof getBinaryFilteredBizBot === 'function') {
        return getBinaryFilteredBizBot(nodes);
    }
    return nodes;
};

const safeTrustInteropContact = async (sock, jid, logger) => {
    if (typeof sock.trustInteropContact === 'function') {
        return sock.trustInteropContact(jid);
    }
    try {
        await sock.query({
            tag: 'iq',
            attrs: { to: S_WHATSAPP_NET, type: 'set', xmlns: 'interop' },
            content: [{ tag: 'trust', attrs: { jid }, content: undefined }]
        });
    } catch (err) {
        logger?.debug?.({ err, jid }, 'trustInteropContact fallback failed');
    }
};

export const buildMemberLabelMessage = (jid, memberLabel) => {
    if (!isJidGroup(jid)) {
        throw new Boom('a member label belongs to a group, so jid must be a group jid', {
            statusCode: 400,
            data: { jid }
        });
    }
    const label = memberLabel === undefined || memberLabel === null
        ? ''
        : String(memberLabel).slice(0, MEMBER_LABEL_MAX_LENGTH);

    return {
        label,
        content: {
            protocolMessage: {
                type: proto.Message.ProtocolMessage.Type.GROUP_MEMBER_LABEL_CHANGE,
                memberLabel: {
                    label,
                    labelTimestamp: unixTimestampSeconds()
                }
            }
        },
        node: {
            tag: 'meta',
            attrs: {
                tag_reason: label ? 'user_update' : 'user_delete',
                appdata: 'member_tag'
            },
            content: undefined
        }
    };
};

export const makeMessagesSocket = (config) => {
    const {
        logger,
        linkPreviewImageThumbnailWidth,
        generateHighQualityLinkPreview,
        options: httpRequestOptions,
        patchMessageBeforeSending,
        cachedGroupMetadata,
        enableRecentMessageCache,
        maxMsgRetryCount
    } = config;

    const sock = makeUsernameSocket(config);
    const {
        ev,
        authState,
        messageMutex,
        signalRepository,
        upsertMessage,
        query: rawQuery,
        fetchPrivacySettings,
        sendNode,
        groupMetadata,
        groupToggleEphemeral,
        registerSocketEndHandler
    } = sock;

    const query = rawQuery;

    const getLIDForPN = signalRepository.lidMapping.getLIDForPN.bind(signalRepository.lidMapping);

    const inFlightTcTokenIssuance = new Set();

    const userDevicesCache = config.userDevicesCache ||
        new NodeCache({
            stdTTL: DEFAULT_CACHE_TTLS.USER_DEVICES,
            useClones: false
        });

    const devicesMutex = makeMutex();

    const messageRetryManager = enableRecentMessageCache
        ? new MessageRetryManager(logger, maxMsgRetryCount)
        : null;

    const encryptionMutex = makeKeyedMutex();

    let mediaConn;
    let mediaHost = DEF_MEDIA_HOST;

    const refreshMediaConn = async (forceGet = false) => {
        const media = await mediaConn;
        if (!media || forceGet || new Date().getTime() - media.fetchDate.getTime() > media.ttl * 1000) {
            mediaConn = (async () => {
                const result = await query({
                    tag: 'iq',
                    attrs: { type: 'set', xmlns: 'w:m', to: S_WHATSAPP_NET },
                    content: [{ tag: 'media_conn', attrs: {} }]
                });
                const mediaConnNode = getBinaryNodeChild(result, 'media_conn');
                const node = {
                    hosts: getBinaryNodeChildren(mediaConnNode, 'host').map(({ attrs }) => ({
                        hostname: attrs.hostname,
                        maxContentLengthBytes: +attrs.maxContentLengthBytes
                    })),
                    auth: mediaConnNode.attrs.auth,
                    ttl: +mediaConnNode.attrs.ttl,
                    fetchDate: new Date()
                };
                logger.debug('fetched media conn');
                if (node.hosts[0]) {
                    mediaHost = node.hosts[0].hostname;
                }
                return node;
            })();
        }
        return mediaConn;
    };

    const sendReceipt = async (jid, participant, messageIds, type) => {
        if (!messageIds || messageIds.length === 0) {
            throw new Boom('missing ids in receipt');
        }
        const node = { tag: 'receipt', attrs: { id: messageIds[0] } };
        const isReadReceipt = type === 'read' || type === 'read-self';
        if (isReadReceipt) {
            node.attrs.t = unixTimestampSeconds().toString();
        }
        if (type === 'sender' && (isPnUser(jid) || isLidUser(jid))) {
            node.attrs.recipient = jid;
            node.attrs.to = participant;
        } else {
            node.attrs.to = jid;
            if (participant) {
                node.attrs.participant = participant;
            }
        }
        if (type) {
            node.attrs.type = type;
        }
        const remainingMessageIds = messageIds.slice(1);
        if (remainingMessageIds.length) {
            node.content = [
                {
                    tag: 'list',
                    attrs: {},
                    content: remainingMessageIds.map(id => ({ tag: 'item', attrs: { id } }))
                }
            ];
        }
        logger.debug({ attrs: node.attrs, messageIds }, 'sending receipt for messages');
        await sendNode(node);
    };

    const sendReceipts = async (keys, type) => {
        const recps = aggregateMessageKeysNotFromMe(keys);
        for (const { jid, participant, messageIds } of recps) {
            await sendReceipt(jid, participant, messageIds, type);
        }
    };

    const readMessages = async (keys) => {
        const privacySettings = await fetchPrivacySettings();
        const readType = privacySettings.readreceipts === 'all' ? 'read' : 'read-self';
        await sendReceipts(keys, readType);
    };

    const assertSessions = async (jids, force = false) => {
        let didFetchNewSession = false;
        const uniqueJids = [...new Set(jids)];
        const jidsRequiringFetch = [];
        logger.debug({ jids }, 'assertSessions call with jids');

        for (const jid of uniqueJids) {
            if (!force) {
                const sessionValidation = await signalRepository.validateSession(jid);
                if (sessionValidation.exists) {
                    continue;
                }
            }
            jidsRequiringFetch.push(jid);
        }

        if (jidsRequiringFetch.length) {
            const wireJids = [
                ...jidsRequiringFetch.filter(jid => !!isLidUser(jid) || !!isHostedLidUser(jid)),
                ...((await signalRepository.lidMapping.getLIDsForPNs(
                    jidsRequiringFetch.filter(jid => !!isPnUser(jid) || !!isHostedPnUser(jid))
                )) || []).map(a => a.lid)
            ];
            logger.debug({ jidsRequiringFetch, wireJids }, 'fetching sessions');
            const result = await query({
                tag: 'iq',
                attrs: { xmlns: 'encrypt', type: 'get', to: S_WHATSAPP_NET },
                content: [
                    {
                        tag: 'key',
                        attrs: {},
                        content: wireJids.map(jid => {
                            const attrs = { jid };
                            if (force) attrs.reason = 'identity';
                            return { tag: 'user', attrs };
                        })
                    }
                ]
            });
            await parseAndInjectE2ESessions(result, signalRepository);
            didFetchNewSession = true;
        }
        return didFetchNewSession;
    };

    const getUSyncDevices = async (jids, useCache, ignoreZeroDevices) => {
        const deviceResults = [];
        if (!useCache) {
            logger.debug('not using cache for devices');
        }
        const toFetch = [];
        const jidsWithUser = jids
            .map(jid => {
                const decoded = jidDecode(jid);
                const user = decoded?.user;
                const device = decoded?.device;
                const isExplicitDevice = typeof device === 'number' && device >= 0;
                if (isExplicitDevice && user) {
                    deviceResults.push({ user, device, jid });
                    return null;
                }
                jid = jidNormalizedUser(jid);
                return { jid, user };
            })
            .filter(jid => jid !== null);

        let mgetDevices;
        if (useCache && userDevicesCache.mget) {
            const usersToFetch = jidsWithUser.map(j => j?.user).filter(Boolean);
            mgetDevices = await userDevicesCache.mget(usersToFetch);
        }

        for (const { jid, user } of jidsWithUser) {
            if (useCache) {
                const devices = mgetDevices?.[user] ||
                    (userDevicesCache.mget ? undefined : (await userDevicesCache.get(user)));
                if (devices) {
                    const devicesWithJid = devices.map(d => ({
                        ...d,
                        jid: jidEncode(d.user, d.server, d.device)
                    }));
                    deviceResults.push(...devicesWithJid);
                    logger.trace({ user }, 'using cache for devices');
                } else {
                    toFetch.push(jid);
                }
            } else {
                toFetch.push(jid);
            }
        }

        if (!toFetch.length) {
            return deviceResults;
        }

        const requestedLidUsers = new Set();
        for (const jid of toFetch) {
            if (isLidUser(jid) || isHostedLidUser(jid)) {
                const user = jidDecode(jid)?.user;
                if (user) requestedLidUsers.add(user);
            }
        }

        const usyncQuery = new USyncQuery().withContext('message').withDeviceProtocol().withLIDProtocol();
        for (const jid of toFetch) {
            usyncQuery.withUser(new USyncUser().withId(jid));
        }
        const result = await sock.executeUSyncQuery(usyncQuery);

        if (result) {
            const lidResults = result.list.filter(a => !!a.lid);
            if (lidResults.length > 0) {
                logger.trace('Storing LID maps from device call');
                await signalRepository.lidMapping.storeLIDPNMappings(
                    lidResults.map(a => ({ lid: a.lid, pn: a.id }))
                );
                try {
                    const lids = lidResults.map(a => a.lid);
                    if (lids.length) {
                        await assertSessions(lids, true);
                    }
                } catch (e) {
                    logger.warn({ e, count: lidResults.length }, 'failed to assert sessions for newly mapped LIDs');
                }
            }

            const extracted = extractDeviceJids(
                result?.list,
                authState.creds.me.id,
                authState.creds.me.lid,
                ignoreZeroDevices
            );
            const deviceMap = {};
            for (const item of extracted) {
                deviceMap[item.user] = deviceMap[item.user] || [];
                deviceMap[item.user]?.push(item);
            }

            for (const [user, userDevices] of Object.entries(deviceMap)) {
                const isLidUser = requestedLidUsers.has(user);
                for (const item of userDevices) {
                    const finalJid = isLidUser
                        ? jidEncode(user, item.server, item.device)
                        : jidEncode(item.user, item.server, item.device);
                    deviceResults.push({ ...item, jid: finalJid });
                    logger.debug(
                        { user: item.user, device: item.device, finalJid, usedLid: isLidUser },
                        'Processed device with LID priority'
                    );
                }
            }

            await devicesMutex.mutex(async () => {
                if (userDevicesCache.mset) {
                    await userDevicesCache.mset(
                        Object.entries(deviceMap).map(([key, value]) => ({ key, value }))
                    );
                } else {
                    for (const key in deviceMap) {
                        if (deviceMap[key]) await userDevicesCache.set(key, deviceMap[key]);
                    }
                }
            });

            const userDeviceUpdates = {};
            for (const [userId, devices] of Object.entries(deviceMap)) {
                if (devices && devices.length > 0) {
                    userDeviceUpdates[userId] = devices.map(d => d.device?.toString() || '0');
                }
            }
            if (Object.keys(userDeviceUpdates).length > 0) {
                try {
                    await authState.keys.set({ 'device-list': userDeviceUpdates });
                    logger.debug(
                        { userCount: Object.keys(userDeviceUpdates).length },
                        'stored user device lists for bulk migration'
                    );
                } catch (error) {
                    logger.warn({ error }, 'failed to store user device lists');
                }
            }
        }
        return deviceResults;
    };

    const updateMemberLabel = async (jid, memberLabel, options = {}) => {
        const { label, content, node } = buildMemberLabelMessage(jid, memberLabel);
        const messageId = await relayMessage(jid, content, {
            ...options,
            additionalNodes: [node, ...(options.additionalNodes ?? [])]
        });
        return { jid, label, messageId };
    };

    const removeMemberLabel = (jid, options = {}) => updateMemberLabel(jid, '', options);

    const sendPeerDataOperationMessage = async (pdoMessage) => {
        if (!authState.creds.me?.id) {
            throw new Boom('Not authenticated');
        }
        const protocolMessage = {
            protocolMessage: {
                peerDataOperationRequestMessage: pdoMessage,
                type: proto.Message.ProtocolMessage.Type.PEER_DATA_OPERATION_REQUEST_MESSAGE
            }
        };
        const meJid = jidNormalizedUser(authState.creds.me.id);
        const msgId = await relayMessage(meJid, protocolMessage, {
            additionalAttributes: { category: 'peer', push_priority: 'high_force' },
            additionalNodes: [{ tag: 'meta', attrs: { appdata: 'default' } }]
        });
        return msgId;
    };

    const createParticipantNodes = async (recipientJids, message, extraAttrs, dsmMessage) => {
        if (!recipientJids.length) {
            return { nodes: [], shouldIncludeDeviceIdentity: false };
        }

        const patched = await patchMessageBeforeSending(message, recipientJids);
        const patchedMessages = Array.isArray(patched)
            ? patched
            : recipientJids.map(jid => ({ recipientJid: jid, message: patched }));

        let shouldIncludeDeviceIdentity = false;
        const meId = authState.creds.me.id;
        const meLid = authState.creds.me?.lid;
        const meLidUser = meLid ? jidDecode(meLid)?.user : null;

        const encryptionPromises = patchedMessages.map(async ({ recipientJid: jid, message: patchedMessage }) => {
            try {
                if (!jid) return null;
                let msgToEncrypt = patchedMessage;
                if (dsmMessage) {
                    const { user: targetUser } = jidDecode(jid);
                    const { user: ownPnUser } = jidDecode(meId);
                    const ownLidUser = meLidUser;
                    const isOwnUser = targetUser === ownPnUser || (ownLidUser && targetUser === ownLidUser);
                    const isExactSenderDevice = jid === meId || (meLid && jid === meLid);
                    if (isOwnUser && !isExactSenderDevice) {
                        msgToEncrypt = dsmMessage;
                        logger.debug({ jid, targetUser }, 'Using DSM for own device');
                    }
                }
                const bytes = encodeWAMessage(msgToEncrypt);
                const mutexKey = jid;
                const node = await encryptionMutex.mutex(mutexKey, async () => {
                    const { type, ciphertext } = await signalRepository.encryptMessage({ jid, data: bytes });
                    if (type === 'pkmsg') {
                        shouldIncludeDeviceIdentity = true;
                    }
                    return {
                        tag: 'to',
                        attrs: { jid },
                        content: [{ tag: 'enc', attrs: { v: '2', type, ...(extraAttrs || {}) }, content: ciphertext }]
                    };
                });
                return node;
            } catch (err) {
                logger.error({ jid, err }, 'Failed to encrypt for recipient');
                return null;
            }
        });

        const nodes = (await Promise.all(encryptionPromises)).filter(node => node !== null);
        if (recipientJids.length > 0 && nodes.length === 0) {
            throw new Boom('All encryptions failed', { statusCode: 500 });
        }
        return { nodes, shouldIncludeDeviceIdentity };
    };

    // FUNGSI stripAiLabelMarkers DIHAPUS KARENA MERUSAK SINKRONISASI

    const relayMessage = async (
        jid,
        message,
        {
            messageId: msgId,
            participant = false,
            noSelfSync = false,
            isSecret = false,
            isProtected = false,
            additionalAttributes,
            additionalNodes,
            useUserDevicesCache,
            useCachedGroupMetadata,
            statusJidList,
            cstoken = true
        } = {}
    ) => {
        const meId = authState.creds.me.id;
        const meLid = authState.creds.me?.lid;
        const isRetryResend = Boolean(participant?.jid);
        if (isRetryResend) noSelfSync = true;

        const isPlainChat = !isJidGroup(jid) &&
            jid !== 'status@broadcast' &&
            jidDecode(jid)?.server !== 'newsletter' &&
            !isJidBot(jid) &&
            !isJidMetaAI(jid) &&
            !message?.richResponseMessage &&
            !message?.botForwardedMessage &&
            !message?.interactiveMessage &&
            !message?.templateMessage;
        // HAPUS BARIS INI: if (isPlainChat) stripAiLabelMarkers(message);

        let shouldIncludeDeviceIdentity = isRetryResend;
        const statusJid = 'status@broadcast';
        const { user, server } = jidDecode(jid);
        const isGroup = server === 'g.us';
        const isStatus = jid === statusJid;
        const isLid = server === 'lid';
        const isNewsletter = server === 'newsletter';
        const isInterop = isInteropUser(jid);
        const isGroupOrStatus = isGroup || isStatus;
        const finalJid = jid;
        const iosBros = config.browser[0] === 'iOS' || config.browser[1] === 'Safari';
        msgId = iosBros ? generateIOSMessageID() : msgId ?? generateMessageIDV2(meId);
        useUserDevicesCache = useUserDevicesCache !== false;
        useCachedGroupMetadata = useCachedGroupMetadata !== false && !isStatus;
        const participants = [];
        const destinationJid = !isStatus ? finalJid : statusJid;
        const binaryNodeContent = [];
        const devices = [];
        let reportingMessage;
        const meMsg = {
            deviceSentMessage: { destinationJid, message },
            messageContextInfo: message.messageContextInfo
        };
        const extraAttrs = {};
        const regexGroupOld = /^(\d{1,15})-(\d+)@g\.us$/;
        const messages = normalizeMessageContent(message);
        const buttonType = getButtonType(messages);

        await authState.keys.transaction(async () => {
            if (isRetryResend && participant?.jid) {
                try {
                    await assertSessions([participant.jid], true);
                } catch (e) {
                    logger.warn({ participant, e }, 'Failed to assert session for participant, continuing anyway');
                }
            }

            const mediaType = getMediaType(message);
            if (mediaType) extraAttrs.mediatype = mediaType;

            if (isNewsletter) {
                const patched = patchMessageBeforeSending ? await patchMessageBeforeSending(message, []) : message;
                const bytes = encodeNewsletterMessage(patched);
                binaryNodeContent.push({ tag: 'plaintext', attrs: {}, content: bytes });
                const stanza = {
                    tag: 'message',
                    attrs: {
                        to: jid,
                        id: msgId,
                        type: getMessageType(message),
                        ...(additionalAttributes || {})
                    },
                    content: binaryNodeContent
                };
                logger.debug({ msgId }, `sending newsletter message to ${jid}`);
                await sendNode(stanza);
                return;
            }

            if (normalizeMessageContent(message)?.pinInChatMessage || normalizeMessageContent(message)?.reactionMessage) {
                extraAttrs['decrypt-fail'] = 'hide';
            }

            if (isGroupOrStatus && !isRetryResend) {
                const [groupData, senderKeyMap] = await Promise.all([
                    (async () => {
                        let groupData = useCachedGroupMetadata && cachedGroupMetadata ? await cachedGroupMetadata(jid) : undefined;
                        if (groupData && Array.isArray(groupData?.participants)) {
                            logger.trace({ jid, participants: groupData.participants.length }, 'using cached group metadata');
                        } else if (!isStatus) {
                            groupData = await groupMetadata(jid);
                        }
                        return groupData;
                    })(),
                    (async () => {
                        if (!participant && !isStatus) {
                            const result = await authState.keys.get('sender-key-memory', [jid]);
                            return result[jid] || {};
                        }
                        return {};
                    })()
                ]);

                const participantsList = groupData ? groupData.participants.map(p => p.id) : [];
                if (groupData?.ephemeralDuration && groupData.ephemeralDuration > 0) {
                    additionalAttributes = { ...additionalAttributes, expiration: groupData.ephemeralDuration.toString() };
                }
                if (isStatus && statusJidList) participantsList.push(...statusJidList);

                const additionalDevices = await getUSyncDevices(participantsList, !!useUserDevicesCache, false);
                devices.push(...additionalDevices);

                if (isGroup) {
                    additionalAttributes = {
                        ...additionalAttributes,
                        addressing_mode: groupData?.addressingMode || 'lid'
                    };
                }

                if (message?.groupStatusMessageV2 && !message?.messageContextInfo?.messageSecret) {
                    message = {
                        ...message,
                        messageContextInfo: {
                            ...(message.messageContextInfo || {}),
                            messageSecret: randomBytes(32)
                        },
                        groupStatusMessageV2: {
                            ...message.groupStatusMessageV2,
                            message: {
                                ...(message.groupStatusMessageV2.message || {}),
                                messageContextInfo: {
                                    ...(message.groupStatusMessageV2.message?.messageContextInfo || {}),
                                    messageSecret: message.messageContextInfo?.messageSecret || randomBytes(32)
                                }
                            }
                        }
                    };
                }

                if (message.listMessage) {
                    const list = message.listMessage;
                    message = {
                        interactiveMessage: {
                            nativeFlowMessage: {
                                buttons: [
                                    {
                                        name: 'single_select',
                                        buttonParamsJson: JSON.stringify({
                                            title: list.buttonText || 'Select',
                                            sections: (list.sections || []).map(section => ({
                                                title: section.title || '',
                                                highlight_label: '',
                                                rows: (section.rows || []).map(row => ({
                                                    header: '',
                                                    title: row.title || '',
                                                    description: row.description || '',
                                                    id: row.rowId || row.id || ''
                                                }))
                                            }))
                                        })
                                    }
                                ],
                                messageParamsJson: '',
                                messageVersion: 1
                            },
                            body: { text: list.description || '' },
                            footer: list.footerText ? { text: list.footerText } : undefined,
                            header: list.title ? { title: list.title, hasMediaAttachment: false, subtitle: '' } : undefined,
                            contextInfo: list.contextInfo
                        }
                    };
                } else if (message.buttonsMessage) {
                    const bMsg = message.buttonsMessage;
                    const buttons = (bMsg.buttons || []).map(btn => ({
                        name: 'quick_reply',
                        buttonParamsJson: JSON.stringify({
                            display_text: btn.buttonText?.displayText || btn.buttonText || '',
                            id: btn.buttonId || btn.buttonText?.displayText || ''
                        })
                    }));
                    message = {
                        interactiveMessage: {
                            nativeFlowMessage: { buttons, messageParamsJson: '', messageVersion: 1 },
                            body: { text: bMsg.contentText || bMsg.text || '' },
                            footer: bMsg.footerText ? { text: bMsg.footerText } : undefined,
                            header: bMsg.text
                                ? { title: bMsg.text, hasMediaAttachment: false, subtitle: '' }
                                : bMsg.imageMessage || bMsg.videoMessage || bMsg.documentMessage
                                    ? {
                                        hasMediaAttachment: true,
                                        ...(bMsg.imageMessage ? { imageMessage: bMsg.imageMessage } : {}),
                                        ...(bMsg.videoMessage ? { videoMessage: bMsg.videoMessage } : {})
                                    }
                                    : undefined,
                            contextInfo: bMsg.contextInfo
                        }
                    };
                } else if (message.templateMessage) {
                    const tmpl = message.templateMessage.hydratedTemplate || message.templateMessage.fourRowTemplate;
                    if (tmpl) {
                        const buttons = (tmpl.hydratedButtons || [])
                            .map(hBtn => {
                                if (hBtn.quickReplyButton) {
                                    return {
                                        name: 'quick_reply',
                                        buttonParamsJson: JSON.stringify({
                                            display_text: hBtn.quickReplyButton.displayText || '',
                                            id: hBtn.quickReplyButton.id || hBtn.quickReplyButton.displayText || ''
                                        })
                                    };
                                } else if (hBtn.urlButton) {
                                    return {
                                        name: 'cta_url',
                                        buttonParamsJson: JSON.stringify({
                                            display_text: hBtn.urlButton.displayText || '',
                                            url: hBtn.urlButton.url || '',
                                            merchant_url: hBtn.urlButton.url || ''
                                        })
                                    };
                                } else if (hBtn.callButton) {
                                    return {
                                        name: 'cta_call',
                                        buttonParamsJson: JSON.stringify({
                                            display_text: hBtn.callButton.displayText || '',
                                            phone_number: hBtn.callButton.phoneNumber || ''
                                        })
                                    };
                                }
                                return null;
                            })
                            .filter(Boolean);
                        message = {
                            interactiveMessage: {
                                nativeFlowMessage: { buttons, messageParamsJson: '', messageVersion: 1 },
                                body: { text: tmpl.hydratedContentText || tmpl.contentText || '' },
                                footer: tmpl.hydratedFooterText ? { text: tmpl.hydratedFooterText } : undefined,
                                header: tmpl.hydratedTitleText
                                    ? { title: tmpl.hydratedTitleText, hasMediaAttachment: false, subtitle: '' }
                                    : tmpl.imageMessage || tmpl.videoMessage || tmpl.documentMessage
                                        ? {
                                            hasMediaAttachment: true,
                                            ...(tmpl.imageMessage ? { imageMessage: tmpl.imageMessage } : {}),
                                            ...(tmpl.videoMessage ? { videoMessage: tmpl.videoMessage } : {})
                                        }
                                        : undefined,
                                contextInfo: tmpl.contextInfo
                            }
                        };
                    }
                }

                const patched = await patchMessageBeforeSending(message);
                if (Array.isArray(patched)) throw new Boom('Per-jid patching is not supported in groups');
                const bytes = encodeWAMessage(patched);
                reportingMessage = patched;
                const groupAddressingMode = additionalAttributes?.['addressing_mode'] || groupData?.addressingMode || 'lid';
                const groupSenderIdentity = groupAddressingMode === 'lid' && meLid ? meLid : meId;
                const { ciphertext, senderKeyDistributionMessage } = await signalRepository.encryptGroupMessage({
                    group: destinationJid,
                    data: bytes,
                    meId: groupSenderIdentity
                });

                const senderKeyRecipients = [];
                for (const device of devices) {
                    const deviceJid = device.jid;
                    const hasKey = !!senderKeyMap[deviceJid];
                    if (!hasKey || (!!participant && !isHostedLidUser(deviceJid) && !isHostedPnUser(deviceJid) && device.device !== 99)) {
                        senderKeyRecipients.push(deviceJid);
                        senderKeyMap[deviceJid] = true;
                    }
                }
                if (senderKeyRecipients.length) {
                    logger.debug({ senderKeyJids: senderKeyRecipients }, 'sending new sender key');
                    const senderKeyMsg = {
                        senderKeyDistributionMessage: {
                            axolotlSenderKeyDistributionMessage: senderKeyDistributionMessage,
                            groupId: destinationJid
                        }
                    };
                    await assertSessions(senderKeyRecipients);
                    const result = await createParticipantNodes(senderKeyRecipients, senderKeyMsg, extraAttrs);
                    shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || result.shouldIncludeDeviceIdentity;
                    participants.push(...result.nodes);
                }
                binaryNodeContent.push({ tag: 'enc', attrs: { v: '2', type: 'skmsg', ...extraAttrs }, content: ciphertext });
                await authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } });
            } else {
                let ownId = meId;
                if (isLid && meLid) {
                    ownId = meLid;
                    logger.debug({ to: jid, ownId }, 'Using LID identity for @lid conversation');
                } else {
                    logger.debug({ to: jid, ownId }, 'Using PN identity for @s.whatsapp.net conversation');
                }
                const { user: ownUser } = jidDecode(ownId);
                if (!participant) {
                    const patchedForReporting = await patchMessageBeforeSending(message, [jid]);
                    reportingMessage = Array.isArray(patchedForReporting)
                        ? patchedForReporting.find(item => item.recipientJid === jid) || patchedForReporting[0]
                        : patchedForReporting;
                }
                if (!isRetryResend) {
                    const targetUserServer = isLid ? 'lid' : isInterop ? 'interop' : 's.whatsapp.net';
                    devices.push({ user, device: 0, jid: jidEncode(user, targetUserServer, 0) });
                    if (user !== ownUser && !isInterop) {
                        const ownUserServer = isLid ? 'lid' : 's.whatsapp.net';
                        const ownUserForAddressing = isLid && meLid ? jidDecode(meLid).user : jidDecode(meId).user;
                        devices.push({
                            user: ownUserForAddressing,
                            device: 0,
                            jid: jidEncode(ownUserForAddressing, ownUserServer, 0)
                        });
                    }
                    if (additionalAttributes?.['category'] !== 'peer' && !isInterop) {
                        devices.length = 0;
                        const senderIdentity = isLid && meLid
                            ? jidEncode(jidDecode(meLid)?.user, 'lid', undefined)
                            : jidEncode(jidDecode(meId)?.user, 's.whatsapp.net', undefined);
                        const sessionDevices = await getUSyncDevices([senderIdentity, jid], true, false);
                        devices.push(...sessionDevices);
                        logger.debug({
                            deviceCount: devices.length,
                            devices: devices.map(d => `${d.user}:${d.device}@${jidDecode(d.jid)?.server}`)
                        }, 'Device enumeration complete with unified addressing');
                    }
                }

                const allRecipients = [];
                const meRecipients = [];
                const otherRecipients = [];
                const { user: mePnUser } = jidDecode(meId);
                const { user: meLidUser } = meLid ? jidDecode(meLid) : { user: null };
                for (const { user, jid } of devices) {
                    const isExactSenderDevice = jid === meId || (meLid && jid === meLid);
                    if (isExactSenderDevice) {
                        logger.debug({ jid, meId, meLid }, 'Skipping exact sender device (whatsmeow pattern)');
                        continue;
                    }
                    const isMe = user === mePnUser || user === meLidUser;
                    let ptcp = false;
                    if (noSelfSync) {
                        if (!isJidGroup(jid) && !isStatus) {
                            if (!(!isMe)) ptcp = true;
                        } else {
                            ptcp = false;
                        }
                    }
                    const hasDevs = jid.includes(':');
                    if (isSecret && (isMe || hasDevs)) ptcp = true;
                    if (isProtected && !isMe && hasDevs) ptcp = true;
                    if (!ptcp) {
                        if (isMe) {
                            meRecipients.push(jid);
                        } else {
                            otherRecipients.push(jid);
                        }
                        allRecipients.push(jid);
                    }
                }

                const isSelfChatDestination = user === mePnUser || user === meLidUser;
                if (!isRetryResend && !isSelfChatDestination && otherRecipients.length === 0) {
                    logger.warn(
                        { jid, deviceCount: devices.length, noSelfSync },
                        'relayMessage: no recipient devices resolved for the other party; aborting to avoid a silent no-op send'
                    );
                    throw new Boom('No devices resolved for recipient — message was not delivered to the other party', {
                        statusCode: 421,
                        data: { jid }
                    });
                }

                await assertSessions(allRecipients);
                const [
                    { nodes: meNodes, shouldIncludeDeviceIdentity: s1 },
                    { nodes: otherNodes, shouldIncludeDeviceIdentity: s2 }
                ] = await Promise.all([
                    createParticipantNodes(meRecipients, meMsg || message, extraAttrs),
                    createParticipantNodes(otherRecipients, message, extraAttrs, meMsg)
                ]);
                participants.push(...meNodes, ...otherNodes);
                if (meRecipients.length > 0 || otherRecipients.length > 0) {
                    additionalAttributes = {
                        ...additionalAttributes,
                        phash: generateParticipantHashV2([...meRecipients, ...otherRecipients])
                    };
                }
                shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || s1 || s2;
            }

            if (isRetryResend) {
                const isParticipantLid = jidDecode(participant.jid).server === 'lid';
                const isMe = areJidsSameUser(participant.jid, isParticipantLid ? meLid : meId);
                const encodedMessageToSend = isMe
                    ? encodeWAMessage({ deviceSentMessage: { destinationJid, message } })
                    : encodeWAMessage(message);
                const { type, ciphertext: encryptedContent } = await signalRepository.encryptMessage({
                    data: encodedMessageToSend,
                    jid: participant.jid
                });
                binaryNodeContent.push({
                    tag: 'enc',
                    attrs: { v: '2', type, count: (participant.count ?? 0).toString() },
                    content: encryptedContent
                });
            }

            if (participants.length) {
                if (additionalAttributes?.['category'] === 'peer') {
                    const peerNode = participants[0]?.content?.[0];
                    if (peerNode) binaryNodeContent.push(peerNode);
                } else if (isInterop) {
                    const recipientNode = participants.find(p => isInteropUser(p?.attrs?.jid));
                    const encNode = (recipientNode ?? participants[0])?.content?.[0];
                    if (encNode) binaryNodeContent.push(encNode);
                } else {
                    binaryNodeContent.push({ tag: 'participants', attrs: {}, content: participants });
                }
            }

            const stanza = {
                tag: 'message',
                attrs: { id: msgId, to: destinationJid, type: getMessageType(message), ...(additionalAttributes || {}) },
                content: binaryNodeContent
            };

            if (shouldIncludeDeviceIdentity) {
                stanza.content.push({
                    tag: 'device-identity',
                    attrs: {},
                    content: encodeSignedDeviceIdentity(authState.creds.account, true)
                });
                logger.debug({ jid }, 'adding device identity');
            }

            if (isGroup && regexGroupOld.test(jid) && !message.reactionMessage) {
                stanza.content.push({ tag: 'multicast', attrs: {} });
            }

            const normForMeta = normalizeMessageContent(message) || messages;
            const isPollMeta =
                normForMeta?.pollCreationMessage ||
                normForMeta?.pollCreationMessageV2 ||
                normForMeta?.pollCreationMessageV3 ||
                normForMeta?.pollCreationMessageV4 ||
                normForMeta?.pollCreationMessageV5 ||
                normForMeta?.pollCreationMessageV6;
            const isPollUpdateMeta = !!normForMeta?.pollUpdateMessage;
            const isEventMeta = !!normForMeta?.eventMessage;

            if (isPollMeta || isPollUpdateMeta || isEventMeta) {
                let attrs;
                if (isEventMeta) {
                    attrs = { event_type: 'creation' };
                } else if (isPollUpdateMeta) {
                    attrs = { polltype: 'update' };
                } else if (isNewsletter && isPollMeta) {
                    const pollMsg =
                        normForMeta?.pollCreationMessage ||
                        normForMeta?.pollCreationMessageV2 ||
                        normForMeta?.pollCreationMessageV3 ||
                        normForMeta?.pollCreationMessageV4 ||
                        normForMeta?.pollCreationMessageV5 ||
                        normForMeta?.pollCreationMessageV6;
                    attrs = {
                        polltype: 'creation',
                        contenttype: pollMsg?.pollContentType === 2 ? 'image' : 'text'
                    };
                } else {
                    attrs = { polltype: 'creation' };
                }
                stanza.content.push({ tag: 'meta', attrs });
            }

            if (!isNewsletter && !isRetryResend && reportingMessage?.messageContextInfo?.messageSecret && shouldIncludeReportingToken(reportingMessage)) {
                try {
                    const encoded = encodeWAMessage(reportingMessage);
                    const reportingKey = { id: msgId, fromMe: true, remoteJid: destinationJid, participant: participant?.jid };
                    const reportingNode = await getMessageReportingToken(encoded, reportingMessage, reportingKey);
                    if (reportingNode) {
                        stanza.content.push(reportingNode);
                        logger.trace({ jid }, 'added reporting token to message');
                    }
                } catch (error) {
                    logger.warn({ jid, trace: error?.stack }, 'failed to attach reporting token');
                }
            }

            let didPushAdditional = false;
            if (!isNewsletter) {
                const norm = normalizeMessageContent(message) || messages || message;
                const isPoll =
                    norm?.pollCreationMessage ||
                    norm?.pollCreationMessageV2 ||
                    norm?.pollCreationMessageV3 ||
                    norm?.pollCreationMessageV4 ||
                    norm?.pollCreationMessageV5 ||
                    norm?.pollCreationMessageV6;
                const isPollUpdate = !!norm?.pollUpdateMessage;
                const isEvent = !!norm?.eventMessage;
                const isProduct = !!norm?.productMessage;
                const isOrder = !!norm?.orderMessage;
                const isAlbum = !!norm?.albumMessage;
                const isCatalog = !!norm?.catalogMessage;
                const isPayment = !!norm?.paymentMessage || !!norm?.paymentInviteMessage;
                const isInteractive = !!norm?.interactiveMessage;
                const isButtons = !!norm?.buttonsMessage;
                const isList = !!norm?.listMessage;
                const isTemplate = !!norm?.templateMessage;

                const needsBiz =
                    isPoll || isPollUpdate || isEvent || isProduct || isOrder ||
                    isAlbum || isCatalog || isPayment || isInteractive ||
                    isButtons || isList || isTemplate || !!buttonType;

                if (needsBiz) {
                    const filteredButtons = safeGetBinaryNodeFilter(additionalNodes ? additionalNodes : []);
                    if (filteredButtons) {
                        stanza.content.push(...(additionalNodes || []));
                        didPushAdditional = true;
                    } else {
                        if (isPoll || isPollUpdate || isEvent) {
                            stanza.content.push({
                                tag: 'biz',
                                attrs: {
                                    actual_actors: '2',
                                    host_storage: '2',
                                    privacy_mode_ts: unixTimestampSeconds().toString()
                                },
                                content: [
                                    isEvent
                                        ? { tag: 'meta', attrs: { event_type: 'creation' } }
                                        : { tag: 'meta', attrs: { polltype: isPollUpdate ? 'update' : 'creation' } }
                                ]
                            });
                        } else {
                            stanza.content.push(getButtonArgs(norm || messages || message));
                        }
                    }
                }
            }

            const isPeerMessage = additionalAttributes?.['category'] === 'peer';
            const is1on1Send = !isGroup && !isRetryResend && !isStatus && !isNewsletter && !isPeerMessage;
            const tcTokenJid = is1on1Send ? await resolveTcTokenJid(destinationJid, getLIDForPN) : destinationJid;
            const contactTcTokenData = is1on1Send ? await authState.keys.get('tctoken', [tcTokenJid]) : {};
            const existingTokenEntry = contactTcTokenData[tcTokenJid];
            let tcTokenBuffer = existingTokenEntry?.token;

            if (tcTokenBuffer?.length && isTcTokenExpired(existingTokenEntry?.timestamp)) {
                logger.debug({ jid: destinationJid, timestamp: existingTokenEntry?.timestamp }, 'tctoken expired, clearing');
                tcTokenBuffer = undefined;
                const cleared = existingTokenEntry?.senderTimestamp !== undefined
                    ? { token: Buffer.alloc(0), senderTimestamp: existingTokenEntry.senderTimestamp }
                    : null;
                try {
                    await authState.keys.set({ tctoken: { [tcTokenJid]: cleared } });
                } catch (err) {
                    logger.debug({ jid: destinationJid, err: err?.message }, 'failed to persist tctoken expiry cleanup');
                }
            }
            if (tcTokenBuffer?.length && sock.serverProps.privacyTokenOn1to1) {
                stanza.content.push({ tag: 'tctoken', attrs: {}, content: tcTokenBuffer });
            }

            if (cstoken && is1on1Send && !tcTokenBuffer?.length) {
                try {
                    const lidJid = await resolveTcTokenJid(destinationJid, getLIDForPN);
                    if (isLidUser(lidJid)) {
                        const saltRes = await authState.keys.get('nct-salt', ['default']);
                        const nctSalt = saltRes?.default;
                        if (nctSalt?.length) {
                            const cs = createHmac('sha256', Buffer.from(nctSalt)).update(Buffer.from(lidJid, 'utf8')).digest();
                            stanza.content.push({ tag: 'cstoken', attrs: {}, content: cs });
                            logger.debug({ jid: destinationJid, lid: lidJid }, 'attached cstoken (nct fallback)');
                        } else {
                            logger.debug({ jid: destinationJid }, 'cstoken requested but no nct salt stored yet');
                        }
                    } else {
                        logger.debug({ jid: destinationJid }, 'cstoken requested but recipient has no LID');
                    }
                } catch (err) {
                    logger.debug({ jid: destinationJid, err: err?.message }, 'cstoken attach failed');
                }
            }

            if (additionalNodes && additionalNodes.length > 0 && !didPushAdditional) {
                stanza.content.push(...additionalNodes);
            }

            logger.debug({ msgId }, `sending message to ${participants.length} devices`);

            if (isPlainChat && Array.isArray(stanza.content)) {
                stanza.content = stanza.content.filter(node => node?.tag !== 'bot');
            }

            await sendNode(stanza);

            if (message.messageContextInfo?.messageSecret) {
                setBotMessageSecret(msgId, message.messageContextInfo.messageSecret, destinationJid);
            }

            const isProtocolMsg = !!normalizeMessageContent(message)?.protocolMessage;
            const isBotOrPSA = destinationJid === PSA_WID || isJidBot(destinationJid) || isJidMetaAI(destinationJid);
            if (is1on1Send && !isProtocolMsg && !isBotOrPSA && shouldSendNewTcToken(existingTokenEntry?.senderTimestamp) && !inFlightTcTokenIssuance.has(tcTokenJid)) {
                inFlightTcTokenIssuance.add(tcTokenJid);
                const issueTimestamp = unixTimestampSeconds();
                const getPNForLID = signalRepository.lidMapping.getPNForLID.bind(signalRepository.lidMapping);
                resolveIssuanceJid(destinationJid, sock.serverProps.lidTrustedTokenIssueToLid, getLIDForPN, getPNForLID)
                    .then(issueJid => issuePrivacyTokens([issueJid], issueTimestamp))
                    .then(async result => {
                        await storeTcTokensFromIqResult({ result, fallbackJid: tcTokenJid, keys: authState.keys, getLIDForPN });
                        const currentData = await authState.keys.get('tctoken', [tcTokenJid]);
                        const currentEntry = currentData[tcTokenJid];
                        const indexWrite = await buildMergedTcTokenIndexWrite(authState.keys, [tcTokenJid]);
                        await authState.keys.set({
                            tctoken: {
                                [tcTokenJid]: { token: Buffer.alloc(0), ...currentEntry, senderTimestamp: issueTimestamp },
                                ...indexWrite
                            }
                        });
                    })
                    .catch(err => logger.debug({ jid: destinationJid, err: err?.message }, 'fire-and-forget tctoken issuance failed'))
                    .finally(() => inFlightTcTokenIssuance.delete(tcTokenJid));
            }

            if (messageRetryManager && !participant) {
                messageRetryManager.addRecentMessage(destinationJid, msgId, message);
            }

            if (isInterop && !isRetryResend) {
                await safeTrustInteropContact(sock, destinationJid, logger).catch(err =>
                    logger.debug({ err, jid: destinationJid }, 'failed to trust interop contact')
                );
            }
        }, meId);

        return msgId;
    };

    const getMessageType = (message) => {
        const normalizedMessage = normalizeMessageContent(message);
        if (!normalizedMessage) return 'text';

        if (normalizedMessage.reactionMessage || normalizedMessage.encReactionMessage) {
            return 'reaction';
        }

        if (
            normalizedMessage.pollCreationMessage ||
            normalizedMessage.pollCreationMessageV2 ||
            normalizedMessage.pollCreationMessageV3 ||
            normalizedMessage.pollCreationMessageV4 ||
            normalizedMessage.pollCreationMessageV5 ||
            normalizedMessage.pollCreationMessageV6 ||
            normalizedMessage.pollUpdateMessage
        ) {
            return 'poll';
        }

        if (normalizedMessage.eventMessage) return 'event';
        if (normalizedMessage.albumMessage) return 'album';
        if (normalizedMessage.productMessage) return 'product';
        if (normalizedMessage.orderMessage) return 'order';
        if (normalizedMessage.interactiveMessage) return 'interactive';
        if (normalizedMessage.buttonsMessage) return 'buttons';
        if (normalizedMessage.listMessage) return 'list';
        if (normalizedMessage.templateMessage) return 'template';
        if (normalizedMessage.paymentMessage || normalizedMessage.paymentInviteMessage) return 'payment';
        if (normalizedMessage.catalogMessage) return 'catalog';
        if (normalizedMessage.groupStatusMessage || normalizedMessage.groupStatusMessageV2) return 'group_status';
        if (normalizedMessage.richResponseMessage) return 'rich';
        if (normalizedMessage.protocolMessage) return 'protocol';
        if (normalizedMessage.revokeMessage) return 'revoke';
        if (normalizedMessage.editedMessage) return 'edited';
        if (normalizedMessage.pinInChatMessage) return 'pin';
        if (normalizedMessage.keepInChatMessage) return 'keep';
        if (normalizedMessage.viewOnceMessage || normalizedMessage.viewOnceMessageV2 || normalizedMessage.viewOnceMessageV2Extension) {
            return 'view_once';
        }
        if (normalizedMessage.documentWithCaptionMessage) return 'document_with_caption';
        if (normalizedMessage.ephemeralMessage) return 'ephemeral';
        if (normalizedMessage.deviceSentMessage) return 'device_sent';
        if (getMediaType(normalizedMessage) !== '') return 'media';
        return 'text';
    };

    const getMediaType = (message) => {
        if (message.imageMessage) return 'image';
        if (message.videoMessage) return message.videoMessage.gifPlayback ? 'gif' : 'video';
        if (message.audioMessage) return message.audioMessage.ptt ? 'ptt' : 'audio';
        if (message.contactMessage) return 'vcard';
        if (message.documentMessage) return 'document';
        if (message.contactsArrayMessage) return 'contact_array';
        if (message.liveLocationMessage) return 'livelocation';
        if (message.stickerMessage) return 'sticker';
        if (message.stickerPackMessage) return 'sticker';
        if (message.listMessage) return 'list';
        if (message.listResponseMessage) return 'list_response';
        if (message.buttonsResponseMessage) return 'buttons_response';
        if (message.orderMessage) return 'order';
        if (message.productMessage) return 'product';
        if (message.interactiveResponseMessage) return 'native_flow_response';
        if (message.groupInviteMessage) return 'url';
        if (message.paymentMessage) return 'payment';
        if (message.paymentInviteMessage) return 'payment_invite';
        if (message.catalogMessage) return 'catalog';
        if (message.eventMessage) return 'event';
        if (message.albumMessage) return 'album';
        if (
            message.pollCreationMessage ||
            message.pollCreationMessageV2 ||
            message.pollCreationMessageV3 ||
            message.pollCreationMessageV4 ||
            message.pollCreationMessageV5 ||
            message.pollCreationMessageV6 ||
            message.pollUpdateMessage
        ) {
            return 'poll';
        }
        if (message.richResponseMessage) return 'rich';
        return '';
    };

    const getButtonType = (message) => {
        if (message.listMessage) return 'list';
        if (message.buttonsMessage) return 'buttons';
        const firstBtn = message.interactiveMessage?.nativeFlowMessage?.buttons?.[0]?.name;
        if (firstBtn) {
            const known = [
                'review_and_pay',
                'review_order',
                'payment_info',
                'payment_key_info',
                'payment_status',
                'payment_method',
                'catalog_message',
                'mpm',
                'cta_catalog',
                'send_location',
                'call_permission_request',
                'wa_payment_transaction_details',
                'automated_greeting_message_view_catalog',
                'quick_reply',
                'cta_url',
                'cta_call',
                'cta_copy',
                'cta_reminder',
                'cta_cancel_reminder',
                'address_message',
                'send_payment_request',
                'single_select',
                'multi_select'
            ];
            if (known.includes(firstBtn)) return firstBtn;
            if (message.interactiveMessage?.nativeFlowMessage) return 'interactive';
            return 'native_flow';
        }
        if (message.interactiveMessage?.nativeFlowMessage) return 'native_flow';
        if (message.templateMessage) return 'template';
        return undefined;
    };

    const getButtonArgs = (message) => {
        const ts = unixTimestampSeconds().toString();
        const baseBiz = {
            tag: 'biz',
            attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts }
        };
        const nativeFlow = message.interactiveMessage?.nativeFlowMessage;
        const firstButtonName = nativeFlow?.buttons?.[0]?.name;

        if (
            message.pollCreationMessage ||
            message.pollCreationMessageV2 ||
            message.pollCreationMessageV3 ||
            message.pollCreationMessageV4 ||
            message.pollCreationMessageV5 ||
            message.pollCreationMessageV6
        ) {
            return {
                tag: 'biz',
                attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts },
                content: [{ tag: 'meta', attrs: { polltype: 'creation' } }]
            };
        }

        if (firstButtonName === 'review_and_pay' || firstButtonName === 'payment_info') {
            return {
                tag: 'biz',
                attrs: { native_flow_name: firstButtonName === 'review_and_pay' ? 'order_details' : firstButtonName }
            };
        }

        const nativeFlowSpecials = [
            'mpm',
            'cta_catalog',
            'send_location',
            'call_permission_request',
            'wa_payment_transaction_details',
            'automated_greeting_message_view_catalog',
            'payment_key_info',
            'payment_status',
            'payment_method',
            'review_order',
            'send_payment_request',
            'address_message'
        ];
        if (nativeFlow && nativeFlowSpecials.includes(firstButtonName)) {
            return {
                tag: 'biz',
                attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts },
                content: [
                    {
                        tag: 'interactive',
                        attrs: { type: 'native_flow', v: '1' },
                        content: [{ tag: 'native_flow', attrs: { v: '2', name: firstButtonName } }]
                    },
                    { tag: 'quality_control', attrs: { source_type: 'third_party' } }
                ]
            };
        }

        if (firstButtonName === 'catalog_message') {
            return {
                tag: 'biz',
                attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts },
                content: [
                    {
                        tag: 'interactive',
                        attrs: { type: 'native_flow', v: '1' },
                        content: [{ tag: 'native_flow', attrs: { v: '2', name: 'catalog_message' } }]
                    },
                    { tag: 'quality_control', attrs: { source_type: 'third_party' } }
                ]
            };
        }

        if (nativeFlow || message.buttonsMessage) {
            return {
                tag: 'biz',
                attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts },
                content: [
                    {
                        tag: 'interactive',
                        attrs: { type: 'native_flow', v: '1' },
                        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
                    },
                    { tag: 'quality_control', attrs: { source_type: 'third_party' } }
                ]
            };
        }

        if (message.listMessage) {
            return {
                tag: 'biz',
                attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts },
                content: [
                    { tag: 'list', attrs: { v: '2', type: 'product_list' } },
                    { tag: 'quality_control', attrs: { source_type: 'third_party' } }
                ]
            };
        }

        if (message.templateMessage) {
            return {
                tag: 'biz',
                attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: ts },
                content: [
                    {
                        tag: 'interactive',
                        attrs: { type: 'native_flow', v: '1' },
                        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
                    },
                    { tag: 'quality_control', attrs: { source_type: 'third_party' } }
                ]
            };
        }

        return baseBiz;
    };

    const issuePrivacyTokens = async (jids, timestamp) => {
        const t = (timestamp ?? unixTimestampSeconds()).toString();
        const result = await query({
            tag: 'iq',
            attrs: { to: S_WHATSAPP_NET, type: 'set', xmlns: 'privacy' },
            content: [
                {
                    tag: 'tokens',
                    attrs: {},
                    content: jids.map(jid => ({
                        tag: 'token',
                        attrs: { jid: jidNormalizedUser(jid), t, type: 'trusted_contact' }
                    }))
                }
            ]
        });
        return result;
    };

    const waUploadToServer = getWAUploadToServer(config, refreshMediaConn);
    const waitForMsgMediaUpdate = bindWaitForEvent(ev, 'messages.media-update');

    registerSocketEndHandler(() => {
        if (!config.userDevicesCache && userDevicesCache.close) {
            userDevicesCache.close();
        }
        mediaConn = undefined;
        if (messageRetryManager) {
            messageRetryManager.clear();
        }
    });

    return {
        ...sock,
        userDevicesCache,
        devicesMutex,
        issuePrivacyTokens,
        assertSessions,
        relayMessage,
        sendReceipt,
        sendReceipts,
        readMessages,
        refreshMediaConn,
        getMediaHost: () => mediaHost,
        waUploadToServer,
        fetchPrivacySettings,
        sendPeerDataOperationMessage,
        createParticipantNodes,
        getUSyncDevices,
        messageRetryManager,
        updateMemberLabel,
        removeMemberLabel,
        updateMediaMessage: async (message) => {
            const content = assertMediaContent(message.message);
            const mediaKey = content.mediaKey;
            const meId = authState.creds.me.id;
            const node = encryptMediaRetryRequest(message.key, mediaKey, meId);
            let error = undefined;
            await Promise.all([
                sendNode(node),
                waitForMsgMediaUpdate(async (update) => {
                    const result = update.find(c => c.key.id === message.key.id);
                    if (result) {
                        if (result.error) {
                            error = result.error;
                        } else {
                            try {
                                const media = decryptMediaRetryData(result.media, mediaKey, result.key.id);
                                if (media.result !== proto.MediaRetryNotification.ResultType.SUCCESS) {
                                    const resultStr = proto.MediaRetryNotification.ResultType[media.result];
                                    throw new Boom(`Media re-upload failed by device (${resultStr})`, {
                                        data: media,
                                        statusCode: getStatusCodeForMediaRetry(media.result) || 404
                                    });
                                }
                                content.directPath = media.directPath;
                                content.url = getUrlFromDirectPath(content.directPath, mediaHost);
                                logger.debug({ directPath: media.directPath, key: result.key }, 'media update successful');
                            } catch (err) {
                                error = err;
                            }
                        }
                        return true;
                    }
                })
            ]);
            if (error) {
                throw error;
            }
            ev.emit('messages.update', [{ key: message.key, update: { message: message.message } }]);
            return message;
        },
        sendTable: async (jid, title, headers, rows, quoted, options = {}) => {
            const { message, messageId } = Utils_1.generateTableContent(title, headers, rows, quoted, options);
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        },
        sendList: async (jid, title, items, quoted, options = {}) => {
            const { message, messageId } = Utils_1.generateListContent(title, items, quoted, options);
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        },
        sendCodeBlock: async (jid, code, quoted, options = {}) => {
            const { message, messageId } = Utils_1.generateCodeBlockContent(code, quoted, options);
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        },
        sendLatex: async (jid, quoted, options) => {
            const { message, messageId } = Utils_1.generateLatexContent(quoted, options);
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        },
        sendLatexImage: async (jid, quoted, options, renderLatexToPng, uploadFn) => {
            const { message, messageId } = await Utils_1.generateLatexImageContent(
                quoted,
                options,
                uploadFn,
                renderLatexToPng
            );
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        },
        sendLatexInlineImage: async (jid, quoted, options, renderLatexToPng, uploadFn) => {
            const { message, messageId } = await Utils_1.generateLatexInlineImageContent(
                quoted,
                options,
                uploadFn,
                renderLatexToPng
            );
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        },
        captureUnifiedResponse: Utils_1.captureUnifiedResponse,
        sendUnifiedResponse: async (jid, quoted, captured, options = {}) => {
            const { message, messageId } = Utils_1.generateUnifiedResponseContent(quoted, captured);
            await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
            return { message, messageId };
        },
        sendRichMessage: async (jid, ...args) => {
            if (Array.isArray(args[0])) {
                const [submessages, quoted, options = {}] = args;
                const { message, messageId } = Utils_1.generateRichMessageContent(submessages, quoted, options);
                await relayMessage(jid, message, { messageId, noSelfSync: options.noSelfSync });
                return { message, messageId };
            }
            const [opts = {}, relayOpts = {}] = args;
            const message = buildRichMessageContent(opts);
            const messageId = relayOpts.messageId || safeGenerateMessageID(sock.user?.id);
            await relayMessage(jid, message, { ...relayOpts, messageId });
            return { message, messageId };
        },
        sendMessage: async (jid, content, options = {}) => {
            const userJid = authState.creds.me.id;
            const luki = new imup(Utils_1, waUploadToServer, relayMessage);
            const { quoted, participant = false, cstoken } = options;
            const messageType = luki.detectType(content);

            if (
                typeof content === 'object' &&
                'disappearingMessagesInChat' in content &&
                typeof content['disappearingMessagesInChat'] !== 'undefined' &&
                isJidGroup(jid)
            ) {
                const { disappearingMessagesInChat } = content;
                const value = typeof disappearingMessagesInChat === 'boolean'
                    ? disappearingMessagesInChat ? WA_DEFAULT_EPHEMERAL : 0
                    : disappearingMessagesInChat;
                await groupToggleEphemeral(jid, value);
                return;
            }

            if (messageType) {
                switch (messageType) {
                    case 'PAYMENT':
                        return await luki.handlePayment(content, jid, quoted);
                    case 'PRODUCT':
                        return await luki.handleProduct(content, jid, quoted);
                    case 'CATALOG':
                        return await luki.handleCatalog(content, jid, quoted);
                    case 'ALBUM':
                        return await luki.handleAlbum(content, jid, quoted);
                    case 'EVENT':
                        return await luki.handleEvent(content, jid, quoted);
                    case 'POLL':
                        return await luki.handlePoll(content, jid, quoted);
                    case 'POLL_V4':
                        return await luki.handlePollV4(content, jid, quoted);
                    case 'POLL_V5':
                        return await luki.handlePollV5(content, jid, quoted);
                    case 'POLL_V6':
                        return await luki.handlePollV6(content, jid, quoted);
                    case 'POLL_RESULT':
                        return await luki.handlePollResult(content, jid, quoted);
                    case 'POLL_UPDATE':
                        return await luki.handlePollUpdate(content, jid, quoted);
                    case 'ORDER':
                        return await luki.handleOrderMessage(content, jid, quoted);
                    case 'GROUP_STATUS':
                        return await luki.handleGroupStory(content, jid, quoted);
                    case 'GROUP_LABEL':
                        return await luki.handleGbLabel(content, jid);
                    case 'INTERACTIVE':
                        return await luki.handleInteractive(content, jid, quoted);
                    case 'BUTTONS':
                        return await luki.handleButtons(content, jid, quoted);
                    case 'LIST':
                        return await luki.handleList(content, jid, quoted);
                    case 'TEMPLATE':
                        return await luki.handleTemplate(content, jid, quoted);
                    case 'RICH':
                        return await luki.handleRich(content, jid, quoted);
                    case 'VIEW_ONCE':
                        return await luki.handleViewOnce(content, jid, quoted);
                    case 'STICKER':
                        return await luki.handleSticker(content, jid, quoted);
                    case 'LOCATION':
                        return await luki.handleLocation(content, jid, quoted);
                    case 'CONTACT':
                        return await luki.handleContact(content, jid, quoted);
                    case 'DELETE':
                        return await luki.handleDelete(content, jid, quoted);
                    case 'REACT':
                        return await luki.handleReact(content, jid, quoted);
                    case 'FORWARD':
                        return await luki.handleForward(content, jid, quoted);
                    case 'PIN':
                        return await luki.handlePin(content, jid, quoted);
                    case 'KEEP':
                        return await luki.handleKeep(content, jid, quoted);
                    case 'EDIT':
                        return await luki.handleEdit(content, jid, quoted);
                    case 'PTV':
                        return await luki.handlePtv(content, jid, quoted);
                    case 'SHARE_PHONE':
                        return await luki.handleSharePhone(content, jid, quoted);
                    case 'REQUEST_PHONE':
                        return await luki.handleRequestPhone(content, jid, quoted);
                    case 'LIMIT_SHARING':
                        return await luki.handleLimitSharing(content, jid, quoted);
                    case 'GROUP_INVITE':
                        return await luki.handleGroupInvite(content, jid, quoted);
                    case 'SONG':
                        return await luki.handleSong(content, jid, quoted);
                    case 'MUSIC':
                        return await luki.handleMusic(content, jid, quoted);
                    case 'SPLIT_PAYMENT':
                        return await luki.handleSplitPayment(content, jid, quoted);
                    case 'SPLIT_PAYMENT_UPDATE':
                        return await luki.handleSplitPaymentUpdate(content, jid, quoted);
                    case 'PAYMENT_REMINDER':
                        return await luki.handlePaymentReminder(content, jid, quoted);
                    case 'PAYMENT_INVITE':
                        return await luki.handlePaymentInvite(content, jid, quoted);
                    case 'RICH_LINK':
                        return await luki.handleRichLink(content, jid, quoted);
                    case 'FLOW_REPLY':
                        return await luki.handleFlowReply(content, jid, quoted);
                    case 'BUTTON_REPLY':
                        return await luki.handleButtonReply(content, jid, quoted);
                    case 'LIST_REPLY':
                        return await luki.handleListReply(content, jid, quoted);
                    case 'POLL_OPTION_IMAGE':
                        return await luki.handlePollOptionImage(content, jid, quoted);
                    case 'SPOILER':
                        return await luki.handleSpoiler(content, jid, quoted);
                    case 'EPHEMERAL':
                        return await luki.handleEphemeral(content, jid, quoted);
                    case 'INTERACTIVE_AS_TEMPLATE':
                        return await luki.handleInteractiveAsTemplate(content, jid, quoted);
                    case 'LOTTIE':
                        return await luki.handleLottie(content, jid, quoted);
                    case 'STATUS_LINK_PREVIEW':
                        return await luki.handleStatusLinkPreview(content, jid, quoted);
                    case 'DISAPPEARING':
                        return await luki.handleDisappearing(content, jid, quoted);
                    case 'MESSAGE_ASSOCIATION':
                        return await luki.handleMessageAssociation(content, jid, quoted);
                    case 'TEMPLATE_BUTTONS':
                        return await luki.handleTemplateButtons(content, jid, quoted);
                    case 'RAW':
                        return await luki.handleRaw(content, jid, quoted);
                }
            }

            const fullMsg = await generateWAMessage(jid, content, {
                logger,
                userJid,
                getUrlInfo: text => getUrlInfo(text, {
                    thumbnailWidth: linkPreviewImageThumbnailWidth,
                    fetchOpts: { timeout: 3000, ...(httpRequestOptions || {}) },
                    logger,
                    uploadImage: generateHighQualityLinkPreview ? waUploadToServer : undefined
                }),
                getProfilePicUrl: sock.profilePictureUrl,
                getCallLink: sock.createCallLink,
                upload: waUploadToServer,
                mediaCache: config.mediaCache,
                options: config.options,
                messageId: generateMessageIDV2(sock.user?.id),
                ...options
            });

            const isEventMsg = 'event' in content && !!content.event;
            const isDeleteMsg = 'delete' in content && !!content.delete;
            const isEditMsg = 'edit' in content && !!content.edit;
            const isPinMsg = 'pin' in content && !!content.pin;
            const isPollMessage = 'poll' in content && !!content.poll;
            const additionalAttributes = {};
            const additionalNodes = [];

            if (isDeleteMsg) {
                if (isJidGroup(content.delete?.remoteJid) && !content.delete?.fromMe) {
                    additionalAttributes.edit = '8';
                } else {
                    additionalAttributes.edit = '7';
                }
            } else if (isEditMsg) {
                additionalAttributes.edit = '1';
            } else if (isPinMsg) {
                additionalAttributes.edit = '2';
            } else if (isPollMessage) {
                additionalNodes.push({ tag: 'meta', attrs: { polltype: 'creation' } });
            } else if (isEventMsg) {
                additionalNodes.push({ tag: 'meta', attrs: { event_type: 'creation' } });
            }

            await relayMessage(jid, fullMsg.message, {
                messageId: fullMsg.key.id,
                useCachedGroupMetadata: options.useCachedGroupMetadata,
                additionalAttributes,
                statusJidList: options.statusJidList,
                additionalNodes: [...(additionalNodes || []), ...(options.additionalNodes || [])],
                participant,
                noSelfSync: options.noSelfSync,
                ...(cstoken !== undefined ? { cstoken } : {})
            });

            if (config.emitOwnEvents) {
                process.nextTick(async () => {
                    await messageMutex.mutex(() => upsertMessage(fullMsg, 'append'));
                });
            }
            return fullMsg;
        },
        sendMessageMembers: async (jid, message, options = {}) => {
            const {
                messageId: idm,
                quoted,
                delayMs = 1500,
                useUserDevicesCache = true,
                cachedGroupMetadata,
                onlyMember = true
            } = options;
            const { server } = jidDecode(jid);
            if (server !== 'g.us') throw new Error('@g.us server required');
            const meId = authState.creds.me.id;
            const groupData = cachedGroupMetadata ? await cachedGroupMetadata(jid) : await groupMetadata(jid);
            const participantJids = selectGroupMemberJids(groupData.participants, meId, {
                onlyMember,
                isSameUser: areJidsSameUser
            });
            logger.info(`Sending message to ${participantJids.length} members from ${jid}`);
            for (let i = 0; i < participantJids.length; i++) {
                const memberJid = participantJids[i];
                try {
                    const msgId = `${idm || safeGenerateMessageID()}_${i}`;
                    const fullMsg = await generateWAMessageFromContent(memberJid, message, {
                        messageId: msgId,
                        quoted
                    });
                    await relayMessage(memberJid, fullMsg.message, {
                        messageId: fullMsg.key.id,
                        useUserDevicesCache,
                        noSelfSync: options.noSelfSync
                    });
                    logger.debug(`Message successfully sent to ${memberJid}`);
                    if (delayMs && i < participantJids.length - 1) {
                        await new Promise(z => setTimeout(z, delayMs));
                    }
                } catch (e) {
                    logger.error({ jid: memberJid, e }, 'Error sending message to');
                }
            }
            return JSON.stringify({
                members_total: participantJids.length,
                message
            }, null, 4);
        }
    };
};
