import { Boom } from '@hapi/boom';
import { proto } from '../../WAProto/index.js';
import {
    areJidsSameUser,
    isHostedLidUser,
    isHostedPnUser,
    isJidBroadcast,
    isJidGroup,
    isJidMetaAI,
    isJidNewsletter,
    isJidStatusBroadcast,
    isLidUser,
    isPnUser
} from '../WABinary/index.js';
import { unpadRandomMax16 } from './generics.js';

export const getDecryptionJid = async (sender, repository) => {
    if (isLidUser(sender) || isHostedLidUser(sender)) {
        return sender;
    }
    const mapped = await repository.lidMapping.getLIDForPN(sender);
    return mapped || sender;
};

const storeMappingFromEnvelope = async (stanza, sender, repository, decryptionJid, logger) => {
    const { senderAlt } = extractAddressingContext(stanza);
    if (senderAlt && isLidUser(senderAlt) && isPnUser(sender) && decryptionJid === sender) {
        try {
            await repository.lidMapping.storeLIDPNMappings([{ lid: senderAlt, pn: sender }]);
            await repository.migrateSession(sender, senderAlt);
            logger.debug({ sender, senderAlt }, 'Stored LID mapping from envelope');
        } catch (error) {
            logger.warn({ sender, senderAlt, error }, 'Failed to store LID mapping');
        }
    }
};

export const NO_MESSAGE_FOUND_ERROR_TEXT = 'Message absent from node';
export const MISSING_KEYS_ERROR_TEXT = 'Key used already or never filled';
export const ACCOUNT_RESTRICTED_TEXT = 'Your account has been restricted';

export const DECRYPTION_RETRY_CONFIG = {
    maxRetries: 3,
    baseDelayMs: 100,
    sessionRecordErrors: ['No session record', 'SessionError: No session record']
};

export const NACK_REASONS = {
    SenderReachoutTimelocked: 463,
    ParsingError: 487,
    UnrecognizedStanza: 488,
    UnrecognizedStanzaClass: 489,
    UnrecognizedStanzaType: 490,
    InvalidProtobuf: 491,
    InvalidHostedCompanionStanza: 493,
    MissingMessageSecret: 495,
    SignalErrorOldCounter: 496,
    MessageDeletedOnPeer: 499,
    UnhandledError: 500,
    UnsupportedAdminRevoke: 550,
    UnsupportedLIDGroup: 551,
    DBOperationFailed: 552
};

export const SERVER_ERROR_CODES = {
    MessageAccountRestriction: '463',
    SmaxInvalid: '479'
};

export const extractAddressingContext = (stanza) => {
    let senderAlt;
    let recipientAlt;
    const sender = stanza.attrs.participant || stanza.attrs.from;
    const addressingMode = stanza.attrs.addressing_mode || (sender?.endsWith('lid') ? 'lid' : 'pn');

    if (addressingMode === 'lid') {
        senderAlt = stanza.attrs.participant_pn || stanza.attrs.sender_pn || stanza.attrs.peer_recipient_pn;
        recipientAlt = stanza.attrs.recipient_pn;
    } else {
        senderAlt = stanza.attrs.participant_lid || stanza.attrs.sender_lid || stanza.attrs.peer_recipient_lid;
        recipientAlt = stanza.attrs.recipient_lid;
    }

    return {
        addressingMode,
        senderAlt,
        recipientAlt
    };
};

const MAX_SECRETS_PER_CHAT = 20;

const botMessageSecrets = new Map();
const botRecentSecretsByChat = new Map();

const pushRecentChatSecret = (chatJid, id, secretBuf) => {
    if (!chatJid || !secretBuf) return;
    const existing = botRecentSecretsByChat.get(chatJid) || [];
    const filtered = existing.filter(item => item.id !== id && !item.secret.equals(secretBuf));
    filtered.unshift({ id, secret: secretBuf });
    if (filtered.length > MAX_SECRETS_PER_CHAT) {
        filtered.length = MAX_SECRETS_PER_CHAT;
    }
    botRecentSecretsByChat.set(chatJid, filtered);
};

export const setBotMessageSecret = (id, secret, chatJid) => {
    if (!id || !secret) return;
    let buf;
    if (Buffer.isBuffer(secret)) {
        buf = secret;
    } else if (secret instanceof Uint8Array) {
        buf = Buffer.from(secret.buffer, secret.byteOffset, secret.byteLength);
    } else if (typeof secret === 'string') {
        buf = Buffer.from(secret, 'base64');
    } else {
        return;
    }
    botMessageSecrets.set(id, buf);
    if (chatJid) {
        pushRecentChatSecret(chatJid, id, buf);
    }
};

export const getBotMessageSecret = (id) => botMessageSecrets.get(id) || null;
export const getRecentBotSecrets = (chatJid) => botRecentSecretsByChat.get(chatJid) || [];
export const clearBotMessageSecret = (id) => botMessageSecrets.delete(id);
export const clearBotSecretsForChat = (chatJid) => botRecentSecretsByChat.delete(chatJid);

export function decodeMessageNode(stanza, meId, meLid) {
    let msgType;
    let chatId;
    let author;
    let fromMe = false;

    const msgId = stanza.attrs.id;
    const from = stanza.attrs.from;
    const participant = stanza.attrs.participant;
    const recipient = stanza.attrs.recipient;

    if (!msgId) {
        throw new Boom('Invalid message stanza: missing id attribute', { data: stanza });
    }
    if (!from) {
        throw new Boom('Invalid message stanza: missing from attribute', { data: stanza });
    }

    const addressingContext = extractAddressingContext(stanza);
    const isMe = (jid) => areJidsSameUser(jid, meId);
    const isMeLid = (jid) => areJidsSameUser(jid, meLid);

    if (isPnUser(from) || isLidUser(from) || isHostedLidUser(from) || isHostedPnUser(from)) {
        if (recipient && !isJidMetaAI(recipient)) {
            if (!isMe(from) && !isMeLid(from)) {
                throw new Boom('recipient present, but msg not from me', { data: stanza });
            }
            if (isMe(from) || isMeLid(from)) {
                fromMe = true;
            }
            chatId = recipient;
        } else {
            if (isMe(from) || isMeLid(from)) {
                fromMe = true;
            }
            chatId = from;
        }
        msgType = 'chat';
        author = from;
    } else if (isJidGroup(from)) {
        if (!participant) {
            throw new Boom('No participant in group message');
        }
        if (isMe(participant) || isMeLid(participant)) {
            fromMe = true;
        }
        msgType = 'group';
        author = participant;
        chatId = from;
    } else if (isJidBroadcast(from)) {
        if (!participant) {
            throw new Boom('No participant in broadcast message');
        }
        const isParticipantMe = isMe(participant);
        if (isJidStatusBroadcast(from)) {
            msgType = isParticipantMe ? 'direct_peer_status' : 'other_status';
        } else {
            msgType = isParticipantMe ? 'peer_broadcast' : 'other_broadcast';
        }
        fromMe = isParticipantMe;
        chatId = from;
        author = participant;
    } else if (isJidNewsletter(from)) {
        msgType = 'newsletter';
        chatId = from;
        author = from;
        if (isMe(from) || isMeLid(from)) {
            fromMe = true;
        }
    } else if (isJidMetaAI(from)) {
        msgType = 'bot';
        chatId = from;
        author = from;
        if (isMe(from) || isMeLid(from)) {
            fromMe = true;
        }
    } else {
        throw new Boom('Unknown message type', { data: stanza });
    }

    const pushname = stanza?.attrs?.notify;

    const key = {
        remoteJid: chatId,
        remoteJidAlt: !isJidGroup(chatId) ? addressingContext.senderAlt : undefined,
        remoteJidUsername: !isJidGroup(chatId)
            ? stanza.attrs.peer_recipient_username || stanza.attrs.recipient_username
            : undefined,
        fromMe,
        id: msgId,
        participant,
        participantAlt: isJidGroup(chatId) ? addressingContext.senderAlt : undefined,
        participantUsername: stanza.attrs.participant ? stanza.attrs.participant_username : undefined,
        addressingMode: addressingContext.addressingMode,
        ...(msgType === 'newsletter' && stanza.attrs.server_id ? { server_id: stanza.attrs.server_id } : {})
    };

    const fullMessage = {
        key,
        category: stanza.attrs.category,
        messageTimestamp: +stanza.attrs.t,
        pushName: pushname,
        broadcast: isJidBroadcast(from)
    };

    if (key.fromMe) {
        fullMessage.status = proto.WebMessageInfo.Status.SERVER_ACK;
    }

    return {
        fullMessage,
        author,
        sender: msgType === 'chat' ? author : chatId
    };
}

const handleEncNode = async ({ tag, attrs, content, stanza, fullMessage, author, sender, repository, logger, meId, meLid }) => {
    if (!(content instanceof Uint8Array)) {
        return false;
    }

    const decryptionJid = await getDecryptionJid(author, repository);

    if (tag !== 'plaintext') {
        await storeMappingFromEnvelope(stanza, author, repository, decryptionJid, logger);
    }

    try {
        const e2eType = tag === 'plaintext' ? 'plaintext' : attrs.type;
        let msgBuffer;

        switch (e2eType) {
            case 'skmsg':
                msgBuffer = await repository.decryptGroupMessage({
                    group: sender,
                    authorJid: author,
                    msg: content
                });
                break;
            case 'pkmsg':
            case 'msg':
                msgBuffer = await repository.decryptMessage({
                    jid: decryptionJid,
                    type: e2eType,
                    ciphertext: content
                });
                break;
            case 'plaintext':
                msgBuffer = content;
                break;
            case 'msmsg':
                throw new Boom('msmsg requires bot message secret', { data: { attrs } });
            default:
                throw new Error(`Unknown e2e type: ${e2eType}`);
        }

        let msg = proto.Message.decode(e2eType !== 'plaintext' ? unpadRandomMax16(msgBuffer) : msgBuffer);
        msg = msg.deviceSentMessage?.message || msg;

        if (msg.senderKeyDistributionMessage) {
            try {
                await repository.processSenderKeyDistributionMessage({
                    authorJid: author,
                    item: msg.senderKeyDistributionMessage
                });
            } catch (err) {
                logger.error({ key: fullMessage.key, err }, 'failed to process sender key distribution message');
            }
        }

        if (fullMessage.message) {
            Object.assign(fullMessage.message, msg);
        } else {
            fullMessage.message = msg;
        }

        return true;
    } catch (err) {
        const errorContext = {
            key: fullMessage.key,
            err,
            messageType: tag === 'plaintext' ? 'plaintext' : attrs.type,
            sender,
            author,
            isSessionRecordError: isSessionRecordError(err)
        };
        logger.error(errorContext, 'failed to decrypt message');

        fullMessage.messageStubType = proto.WebMessageInfo.StubType.CIPHERTEXT;
        fullMessage.messageStubParameters = [err.message.toString()];

        return false;
    }
};

const handleVerifiedName = (content, fullMessage) => {
    if (!(content instanceof Uint8Array)) return;
    try {
        const cert = proto.VerifiedNameCertificate.decode(content);
        const details = proto.VerifiedNameCertificate.Details.decode(cert.details);
        fullMessage.verifiedBizName = details.verifiedName;
    } catch (err) {
        // ignore malformed verified name
    }
};

const handleUnavailable = (attrs, fullMessage) => {
    if (attrs.type === 'view_once') {
        fullMessage.key.isViewOnce = true;
        return;
    }
    if (attrs.type === 'bot_unavailable_fanout' ||
        attrs.type === 'hosted_unavailable_fanout' ||
        attrs.type === 'view_once_unavailable_fanout') {
        fullMessage.key.unavailableType = attrs.type;
        return;
    }
    fullMessage.key.unavailableType = attrs.type || 'unknown';
};

const handleMeta = (attrs, fullMessage) => {
    if (attrs?.polltype) {
        fullMessage.key.pollType = attrs.polltype;
    }
    if (attrs?.event_type) {
        fullMessage.key.eventType = attrs.event_type;
    }
    if (attrs?.is_status_mention === 'true') {
        fullMessage.key.isStatusMention = true;
    }
    if (attrs?.appdata) {
        fullMessage.key.appdata = attrs.appdata;
    }
    if (attrs?.tag_reason) {
        fullMessage.key.tagReason = attrs.tag_reason;
    }
};

const handleBiz = (attrs, fullMessage) => {
    if (attrs?.native_flow_name) {
        fullMessage.key.nativeFlowName = attrs.native_flow_name;
    }
    if (attrs?.actual_actors) {
        fullMessage.key.actualActors = attrs.actual_actors;
    }
    if (attrs?.host_storage) {
        fullMessage.key.hostStorage = attrs.host_storage;
    }
    if (attrs?.privacy_mode_ts) {
        fullMessage.key.privacyModeTs = attrs.privacy_mode_ts;
    }
};

export const decryptMessageNode = (stanza, meId, meLid, repository, logger) => {
    const { fullMessage, author, sender } = decodeMessageNode(stanza, meId, meLid);

    return {
        fullMessage,
        category: stanza.attrs.category,
        author,
        async decrypt() {
            let decryptables = 0;

            if (Array.isArray(stanza.content)) {
                for (const child of stanza.content) {
                    const { tag, attrs, content } = child;

                    if (tag === 'verified_name') {
                        handleVerifiedName(content, fullMessage);
                        continue;
                    }

                    if (tag === 'unavailable') {
                        handleUnavailable(attrs, fullMessage);
                        continue;
                    }

                    if (tag === 'meta') {
                        handleMeta(attrs, fullMessage);
                        continue;
                    }

                    if (tag === 'biz') {
                        handleBiz(attrs, fullMessage);
                        continue;
                    }

                    if (tag === 'bot') {
                        fullMessage.key.isBot = true;
                        if (attrs?.biz_bot) fullMessage.key.bizBot = attrs.biz_bot;
                        continue;
                    }

                    if (tag === 'device-identity') {
                        fullMessage.key.hasDeviceIdentity = true;
                        continue;
                    }

                    if (tag === 'participants') {
                        fullMessage.key.hasParticipants = true;
                        continue;
                    }

                    if (tag === 'multicast') {
                        fullMessage.key.isMulticast = true;
                        continue;
                    }

                    if (tag === 'enc' || tag === 'plaintext') {
                        if (attrs.count) {
                            fullMessage.retryCount = Number(attrs.count);
                        }
                        if (tag === 'enc' && attrs.type === 'msmsg') {
                            // msmsg requires bot message secret, mark as pending
                            fullMessage.key.needsBotSecret = true;
                            continue;
                        }
                        if (!(content instanceof Uint8Array)) {
                            continue;
                        }
                        decryptables += 1;
                        await handleEncNode({
                            tag,
                            attrs,
                            content,
                            stanza,
                            fullMessage,
                            author,
                            sender,
                            repository,
                            logger,
                            meId,
                            meLid
                        });
                        continue;
                    }

                    if (tag === 'tctoken') {
                        fullMessage.key.hasTcToken = true;
                        continue;
                    }

                    if (tag === 'cstoken') {
                        fullMessage.key.hasCsToken = true;
                        continue;
                    }

                    if (tag === 'reporting') {
                        fullMessage.key.hasReportingToken = true;
                        continue;
                    }
                }
            }

            if (!decryptables && !fullMessage.key?.isViewOnce) {
                fullMessage.messageStubType = proto.WebMessageInfo.StubType.CIPHERTEXT;
                fullMessage.messageStubParameters = [NO_MESSAGE_FOUND_ERROR_TEXT];
            }
        }
    };
};

function isSessionRecordError(error) {
    const errorMessage = error?.message || error?.toString() || '';
    return DECRYPTION_RETRY_CONFIG.sessionRecordErrors.some(errorPattern => errorMessage.includes(errorPattern));
}

export const getMessageTypeFromStanza = (stanza) => {
    const from = stanza.attrs.from || '';
    if (isJidGroup(from)) return 'group';
    if (isJidNewsletter(from)) return 'newsletter';
    if (isJidMetaAI(from)) return 'bot';
    if (isJidStatusBroadcast(from)) return 'status';
    if (isJidBroadcast(from)) return 'broadcast';
    if (isPnUser(from) || isLidUser(from) || isHostedLidUser(from) || isHostedPnUser(from)) return 'chat';
    return 'unknown';
};

export const isDecryptableNode = (stanza) => {
    if (!Array.isArray(stanza.content)) return false;
    return stanza.content.some(({ tag, attrs }) => tag === 'enc' || tag === 'plaintext' || attrs?.type === 'msmsg');
};

export const extractMediaInfo = (stanza) => {
    if (!Array.isArray(stanza.content)) return null;
    const encNode = stanza.content.find(({ tag }) => tag === 'enc');
    if (!encNode) return null;
    return {
        type: encNode.attrs.type,
        mediatype: encNode.attrs.mediatype,
        count: encNode.attrs.count ? Number(encNode.attrs.count) : 0,
        decryptFail: encNode.attrs['decrypt-fail'],
        isRetry: !!encNode.attrs.count
    };
};

export const extractPollInfo = (stanza) => {
    if (!Array.isArray(stanza.content)) return null;
    const metaNode = stanza.content.find(({ tag }) => tag === 'meta');
    if (!metaNode) return null;
    return {
        polltype: metaNode.attrs.polltype,
        event_type: metaNode.attrs.event_type,
        contenttype: metaNode.attrs.contenttype
    };
};

export const extractParticipantInfo = (stanza) => {
    return {
        participant: stanza.attrs.participant,
        participant_pn: stanza.attrs.participant_pn,
        participant_lid: stanza.attrs.participant_lid,
        participant_username: stanza.attrs.participant_username,
        addressing_mode: stanza.attrs.addressing_mode
    };
};

export const extractReceiptInfo = (stanza) => {
    return {
        id: stanza.attrs.id,
        type: stanza.attrs.type,
        t: stanza.attrs.t,
        recipient: stanza.attrs.recipient,
        participant: stanza.attrs.participant,
        from: stanza.attrs.from
    };
};

export const extractCallInfo = (stanza) => {
    if (!Array.isArray(stanza.content)) return null;
    const callChild = stanza.content.find(({ tag }) => tag === 'call' || tag === 'offer' || tag === 'accept' || tag === 'reject' || tag === 'terminate');
    if (!callChild) return null;
    return {
        tag: callChild.tag,
        id: callChild.attrs['call-id'] || callChild.attrs.id,
        from: callChild.attrs.from || callChild.attrs['call-creator'],
        isVideo: !!callChild.attrs.video,
        isGroup: callChild.attrs.type === 'group',
        groupJid: callChild.attrs['group-jid']
    };
};

export const isEncryptedMessage = (stanza) => {
    if (!Array.isArray(stanza.content)) return false;
    return stanza.content.some(({ tag, attrs }) => tag === 'enc' && attrs?.type && attrs.type !== 'msmsg');
};

export const isPlaintextMessage = (stanza) => {
    if (!Array.isArray(stanza.content)) return false;
    return stanza.content.some(({ tag }) => tag === 'plaintext');
};

export const isBotMessage = (stanza) => {
    if (!Array.isArray(stanza.content)) return false;
    return stanza.content.some(({ tag }) => tag === 'bot');
};

export const isPollMessage = (stanza) => {
    if (!Array.isArray(stanza.content)) return false;
    const metaNode = stanza.content.find(({ tag }) => tag === 'meta');
    return !!metaNode?.attrs?.polltype;
};

export const isEventMessage = (stanza) => {
    if (!Array.isArray(stanza.content)) return false;
    const metaNode = stanza.content.find(({ tag }) => tag === 'meta');
    return !!metaNode?.attrs?.event_type;
};
