const toBase64Json = (value) => Buffer.from(JSON.stringify(value)).toString('base64');

const DEFAULT_BOT_FIELDS = {
    forwardedAiBotMessageInfo: {
        botJid: '0@bot'
    },
    forwardOrigin: 4,
    botMessageSharingInfo: {
        botEntryPointOrigin: 1,
        forwardingScore: 1
    }
};

const SUBMESSAGE_TYPES = {
    TEXT: 'text',
    MARKDOWN: 'markdown',
    CODE: 'code',
    TABLE: 'table',
    LIST: 'list',
    LATEX: 'latex',
    IMAGE: 'image',
    VIDEO: 'video',
    AUDIO: 'audio',
    DOCUMENT: 'document',
    STICKER: 'sticker',
    LOCATION: 'location',
    CONTACT: 'contact',
    POLL: 'poll',
    INTERACTIVE: 'interactive',
    BUTTONS: 'buttons',
    LIST_MESSAGE: 'listMessage',
    TEMPLATE: 'template',
    EVENT: 'event',
    ALBUM: 'album',
    PRODUCT: 'product',
    CATALOG: 'catalog',
    ORDER: 'order',
    PAYMENT: 'payment',
    FLOW: 'flow',
    RICH: 'rich',
    UNIFIED: 'unified',
    REACTION: 'reaction',
    VIEW_ONCE: 'viewOnce'
};

const normalizeText = (text) => {
    if (typeof text === 'string') return text;
    if (text && typeof text === 'object') {
        if (typeof text.text === 'string') return text.text;
        if (typeof text.messageText === 'string') return text.messageText;
    }
    return '';
};

const buildTextSubmessage = (text) => ({
    messageText: normalizeText(text)
});

const buildMarkdownSubmessage = (text) => ({
    messageText: normalizeText(text),
    markdown: true
});

const buildCodeSubmessage = (code, language = '') => ({
    messageText: typeof code === 'string'
        ? '```' + (language ? language + '\n' : '') + code + '```'
        : normalizeText(code)
});

const buildTableSubmessage = (title, headers, rows) => {
    const headerLine = '| ' + headers.join(' | ') + ' |';
    const separatorLine = '| ' + headers.map(() => '---').join(' | ') + ' |';
    const rowLines = rows.map(
        (row) => '| ' + row.map((cell) => String(cell ?? '')).join(' | ') + ' |'
    );
    return {
        messageText: [title, '', headerLine, separatorLine, ...rowLines].join('\n'),
        markdown: true
    };
};

const buildListSubmessage = (items, ordered = false) => {
    const lines = items.map((item, idx) => {
        const text = typeof item === 'string' ? item : normalizeText(item?.text ?? item?.title ?? '');
        return ordered ? `${idx + 1}. ${text}` : `• ${text}`;
    });
    return {
        messageText: lines.join('\n'),
        markdown: true
    };
};

const buildLatexSubmessage = (latex, inline = false) => ({
    messageText: inline ? `$${latex}$` : `$$\n${latex}\n$$`,
    markdown: true
});

const buildMediaSubmessage = (type, media, caption = '') => {
    const key = `${type}Message`;
    return {
        [key]: {
            ...media,
            ...(caption ? { caption } : {})
        }
    };
};

const buildLocationSubmessage = (location) => ({
    locationMessage: {
        degreesLatitude: location.latitude ?? location.degreesLatitude ?? 0,
        degreesLongitude: location.longitude ?? location.degreesLongitude ?? 0,
        name: location.name ?? '',
        address: location.address ?? '',
        url: location.url ?? '',
        isLive: !!location.isLive,
        accuracyInMeters: location.accuracyInMeters ?? 0,
        speedInMps: location.speedInMps ?? 0,
        degreesClockwiseFromMagneticNorth: location.degreesClockwiseFromMagneticNorth ?? 0,
        comment: location.comment ?? ''
    }
});

const buildContactSubmessage = (contact) => ({
    contactMessage: {
        displayName: contact.displayName ?? contact.fullName ?? '',
        vcard: contact.vcard ?? ''
    }
});

const buildPollSubmessage = (poll) => ({
    pollCreationMessage: {
        name: poll.name,
        options: (poll.options || poll.values || []).map((opt) => ({
            optionName: typeof opt === 'string' ? opt : (opt?.name ?? '')
        })),
        selectableOptionsCount: poll.selectableCount ?? 1,
        pollContentType: poll.contentType ?? 0,
        ...(poll.type === 'QUIZ' && poll.answer
            ? {
                  pollType: 1,
                  correctOption: { optionName: poll.answer }
              }
            : {})
    }
});

const buildInteractiveSubmessage = (interactive) => ({
    interactiveMessage: {
        body: { text: interactive.body?.text ?? interactive.body ?? '' },
        ...(interactive.footer
            ? { footer: { text: interactive.footer.text ?? interactive.footer } }
            : {}),
        ...(interactive.header ? { header: interactive.header } : {}),
        nativeFlowMessage: {
            buttons: (interactive.buttons || []).map((btn) => ({
                name: btn.name,
                buttonParamsJson:
                    typeof btn.buttonParamsJson === 'string'
                        ? btn.buttonParamsJson
                        : JSON.stringify(btn.buttonParamsJson || {})
            })),
            messageParamsJson: interactive.messageParamsJson ?? '',
            messageVersion: interactive.messageVersion ?? 1
        }
    }
});

const buildButtonsSubmessage = (buttons) => ({ buttonsMessage: buttons });

const buildListMessageSubmessage = (listMessage) => ({ listMessage });

const buildTemplateSubmessage = (template) => ({ templateMessage: template });

const buildEventSubmessage = (event) => ({
    eventMessage: {
        name: event.name,
        description: event.description ?? '',
        location: event.location ?? { degreesLatitude: 0, degreesLongitude: 0, name: '' },
        joinLink: event.joinLink ?? '',
        startTime: event.startTime ?? Date.now(),
        endTime: event.endTime ?? Date.now() + 3600000,
        isCanceled: event.isCanceled ?? false,
        extraGuestsAllowed: event.extraGuestsAllowed !== false
    }
});

const buildAlbumSubmessage = (album) => ({
    albumMessage: {
        expectedImageCount: album.expectedImageCount ?? 0,
        expectedVideoCount: album.expectedVideoCount ?? 0
    }
});

const buildProductSubmessage = (product) => ({ productMessage: product });

const buildCatalogSubmessage = (catalog) => ({ catalogMessage: catalog });

const buildOrderSubmessage = (order) => ({ orderMessage: order });

const buildPaymentSubmessage = (payment) => ({ requestPaymentMessage: payment });

const buildFlowSubmessage = (flow) => ({
    interactiveMessage: {
        body: { text: flow.body ?? '' },
        footer: flow.footer ? { text: flow.footer } : undefined,
        header: flow.header ?? undefined,
        nativeFlowMessage: {
            buttons: [
                {
                    name: 'flow',
                    buttonParamsJson: JSON.stringify({
                        flow_id: flow.flowId,
                        flow_message_version: flow.version ?? '3',
                        flow_cta: flow.cta ?? 'Buka',
                        flow_action: flow.action ?? 'navigate',
                        ...(flow.actionPayload
                            ? { flow_action_payload: flow.actionPayload }
                            : {}),
                        ...(flow.token ? { flow_token: flow.token } : {})
                    })
                }
            ],
            messageParamsJson: '',
            messageVersion: 1
        }
    }
});

const buildRichSubmessage = (rich) =>
    buildRichMessageContent(rich).botForwardedMessage.message.richResponseMessage;

const buildUnifiedSubmessage = (unified) => ({
    unifiedResponse: toBase64Json(unified)
});

const buildReactionSubmessage = (reaction) => ({
    reactionMessage: {
        key: reaction.key,
        text: reaction.text ?? '',
        senderTimestampMs: reaction.senderTimestampMs ?? Date.now(),
        groupingKey: reaction.groupingKey ?? ''
    }
});

const buildViewOnceSubmessage = (viewOnce) => ({ viewOnceMessageV2: viewOnce });

const SUBMESSAGE_BUILDERS = {
    [SUBMESSAGE_TYPES.TEXT]: (sub) => buildTextSubmessage(sub.text ?? sub.messageText ?? sub),
    [SUBMESSAGE_TYPES.MARKDOWN]: (sub) => buildMarkdownSubmessage(sub.text ?? sub.messageText ?? sub),
    [SUBMESSAGE_TYPES.CODE]: (sub) => buildCodeSubmessage(sub.code, sub.language),
    [SUBMESSAGE_TYPES.TABLE]: (sub) => buildTableSubmessage(sub.title, sub.headers, sub.rows),
    [SUBMESSAGE_TYPES.LIST]: (sub) => buildListSubmessage(sub.items, !!sub.ordered),
    [SUBMESSAGE_TYPES.LATEX]: (sub) => buildLatexSubmessage(sub.latex, !!sub.inline),
    [SUBMESSAGE_TYPES.IMAGE]: (sub) => buildMediaSubmessage('image', sub.image, sub.caption),
    [SUBMESSAGE_TYPES.VIDEO]: (sub) => buildMediaSubmessage('video', sub.video, sub.caption),
    [SUBMESSAGE_TYPES.AUDIO]: (sub) => buildMediaSubmessage('audio', sub.audio, sub.caption),
    [SUBMESSAGE_TYPES.DOCUMENT]: (sub) => buildMediaSubmessage('document', sub.document, sub.caption),
    [SUBMESSAGE_TYPES.STICKER]: (sub) => buildMediaSubmessage('sticker', sub.sticker),
    [SUBMESSAGE_TYPES.LOCATION]: (sub) => buildLocationSubmessage(sub.location ?? sub),
    [SUBMESSAGE_TYPES.CONTACT]: (sub) => buildContactSubmessage(sub.contact ?? sub),
    [SUBMESSAGE_TYPES.POLL]: (sub) => buildPollSubmessage(sub.poll ?? sub),
    [SUBMESSAGE_TYPES.INTERACTIVE]: (sub) => buildInteractiveSubmessage(sub.interactive ?? sub),
    [SUBMESSAGE_TYPES.BUTTONS]: (sub) => buildButtonsSubmessage(sub.buttons ?? sub),
    [SUBMESSAGE_TYPES.LIST_MESSAGE]: (sub) => buildListMessageSubmessage(sub.listMessage ?? sub),
    [SUBMESSAGE_TYPES.TEMPLATE]: (sub) => buildTemplateSubmessage(sub.template ?? sub),
    [SUBMESSAGE_TYPES.EVENT]: (sub) => buildEventSubmessage(sub.event ?? sub),
    [SUBMESSAGE_TYPES.ALBUM]: (sub) => buildAlbumSubmessage(sub.album ?? sub),
    [SUBMESSAGE_TYPES.PRODUCT]: (sub) => buildProductSubmessage(sub.product ?? sub),
    [SUBMESSAGE_TYPES.CATALOG]: (sub) => buildCatalogSubmessage(sub.catalog ?? sub),
    [SUBMESSAGE_TYPES.ORDER]: (sub) => buildOrderSubmessage(sub.order ?? sub),
    [SUBMESSAGE_TYPES.PAYMENT]: (sub) => buildPaymentSubmessage(sub.payment ?? sub),
    [SUBMESSAGE_TYPES.FLOW]: (sub) => buildFlowSubmessage(sub.flow ?? sub),
    [SUBMESSAGE_TYPES.RICH]: (sub) => buildRichSubmessage(sub.rich ?? sub),
    [SUBMESSAGE_TYPES.UNIFIED]: (sub) => buildUnifiedSubmessage(sub.unified ?? sub),
    [SUBMESSAGE_TYPES.REACTION]: (sub) => buildReactionSubmessage(sub.reaction ?? sub),
    [SUBMESSAGE_TYPES.VIEW_ONCE]: (sub) => buildViewOnceSubmessage(sub.viewOnce ?? sub)
};

const detectSubmessageType = (sub) => {
    if (!sub || typeof sub !== 'object') return SUBMESSAGE_TYPES.TEXT;
    if (typeof sub === 'string') return SUBMESSAGE_TYPES.TEXT;
    if (sub.type && SUBMESSAGE_BUILDERS[sub.type]) return sub.type;
    if (sub.messageText !== undefined) return SUBMESSAGE_TYPES.TEXT;
    if (sub.text !== undefined && sub.markdown) return SUBMESSAGE_TYPES.MARKDOWN;
    if (sub.text !== undefined) return SUBMESSAGE_TYPES.TEXT;
    if (sub.code !== undefined) return SUBMESSAGE_TYPES.CODE;
    if (sub.headers && sub.rows) return SUBMESSAGE_TYPES.TABLE;
    if (sub.items !== undefined) return SUBMESSAGE_TYPES.LIST;
    if (sub.latex !== undefined) return SUBMESSAGE_TYPES.LATEX;
    if (sub.image !== undefined) return SUBMESSAGE_TYPES.IMAGE;
    if (sub.video !== undefined) return SUBMESSAGE_TYPES.VIDEO;
    if (sub.audio !== undefined) return SUBMESSAGE_TYPES.AUDIO;
    if (sub.document !== undefined) return SUBMESSAGE_TYPES.DOCUMENT;
    if (sub.sticker !== undefined) return SUBMESSAGE_TYPES.STICKER;
    if (sub.location !== undefined) return SUBMESSAGE_TYPES.LOCATION;
    if (sub.contact !== undefined) return SUBMESSAGE_TYPES.CONTACT;
    if (sub.poll !== undefined) return SUBMESSAGE_TYPES.POLL;
    if (sub.interactive !== undefined) return SUBMESSAGE_TYPES.INTERACTIVE;
    if (sub.buttons !== undefined) return SUBMESSAGE_TYPES.BUTTONS;
    if (sub.listMessage !== undefined) return SUBMESSAGE_TYPES.LIST_MESSAGE;
    if (sub.template !== undefined) return SUBMESSAGE_TYPES.TEMPLATE;
    if (sub.event !== undefined) return SUBMESSAGE_TYPES.EVENT;
    if (sub.album !== undefined) return SUBMESSAGE_TYPES.ALBUM;
    if (sub.product !== undefined) return SUBMESSAGE_TYPES.PRODUCT;
    if (sub.catalog !== undefined) return SUBMESSAGE_TYPES.CATALOG;
    if (sub.order !== undefined) return SUBMESSAGE_TYPES.ORDER;
    if (sub.payment !== undefined) return SUBMESSAGE_TYPES.PAYMENT;
    if (sub.flow !== undefined) return SUBMESSAGE_TYPES.FLOW;
    if (sub.rich !== undefined) return SUBMESSAGE_TYPES.RICH;
    if (sub.unified !== undefined) return SUBMESSAGE_TYPES.UNIFIED;
    if (sub.reaction !== undefined) return SUBMESSAGE_TYPES.REACTION;
    if (sub.viewOnce !== undefined) return SUBMESSAGE_TYPES.VIEW_ONCE;
    return SUBMESSAGE_TYPES.TEXT;
};

const buildSubmessage = (sub) => {
    const type = detectSubmessageType(sub);
    const builder = SUBMESSAGE_BUILDERS[type];
    if (!builder) {
        throw new Error(`Unknown submessage type: ${type}`);
    }
    const built = builder(sub);
    if (!built || typeof built !== 'object') {
        throw new Error(`Invalid submessage result for type: ${type}`);
    }
    return built;
};

export const buildRichMessageContent = (opts = {}) => {
    const {
        unifiedResponse,
        submessages,
        contextInfo,
        originalRecipientMetadata,
        messageType = 1,
        aiLabel,
        botForwarded
    } = opts;

    const builtSubmessages =
        Array.isArray(submessages) && submessages.length
            ? submessages.map(buildSubmessage)
            : undefined;

    const richResponseMessage = {
        messageType,
        ...(builtSubmessages && { submessages: builtSubmessages }),
        ...(unifiedResponse && { unifiedResponse: toBase64Json(unifiedResponse) }),
        contextInfo: {
            ...contextInfo,
            ...DEFAULT_BOT_FIELDS,
            ...(aiLabel ? { aiLabel } : {}),
            ...(botForwarded !== undefined ? { botForwarded: !!botForwarded } : {})
        },
        ...(originalRecipientMetadata && {
            originalRecipientMetadata: toBase64Json(originalRecipientMetadata)
        })
    };

    return {
        botForwardedMessage: {
            message: {
                richResponseMessage
            }
        }
    };
};

export const buildUnifiedResponseContent = (captured, contextInfo, originalRecipientMetadata) => {
    return buildRichMessageContent({
        unifiedResponse: captured,
        contextInfo,
        originalRecipientMetadata
    });
};

export const buildRichTextMessage = (text, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.TEXT, text }]
    });
};

export const buildRichMarkdownMessage = (markdown, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.MARKDOWN, text: markdown }]
    });
};

export const buildRichCodeMessage = (code, language = '', opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.CODE, code, language }]
    });
};

export const buildRichTableMessage = (title, headers, rows, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.TABLE, title, headers, rows }]
    });
};

export const buildRichListMessage = (items, ordered = false, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.LIST, items, ordered }]
    });
};

export const buildRichLatexMessage = (latex, inline = false, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.LATEX, latex, inline }]
    });
};

export const buildRichImageMessage = (image, caption = '', opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.IMAGE, image, caption }]
    });
};

export const buildRichPollMessage = (poll, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.POLL, poll }]
    });
};

export const buildRichInteractiveMessage = (interactive, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.INTERACTIVE, interactive }]
    });
};

export const buildRichFlowMessage = (flow, opts = {}) => {
    return buildRichMessageContent({
        ...opts,
        submessages: [{ type: SUBMESSAGE_TYPES.FLOW, flow }]
    });
};

export const parseRichMessage = (message) => {
    if (!message) return null;

    let current = message;
    const wrappers = [
        'ephemeralMessage',
        'viewOnceMessage',
        'viewOnceMessageV2',
        'viewOnceMessageV2Extension',
        'documentWithCaptionMessage'
    ];
    for (let i = 0; i < 8 && current && typeof current === 'object'; i++) {
        const wrapper = wrappers.find((key) => current[key]?.message);
        if (!wrapper) break;
        current = current[wrapper].message;
    }

    if (!current || typeof current !== 'object') return null;

    const botForwarded = current.botForwardedMessage;
    if (!botForwarded) return null;

    const rich = botForwarded.message?.richResponseMessage ?? botForwarded.richResponseMessage;
    if (!rich) return null;

    const safeParseBase64Json = (str) => {
        if (typeof str !== 'string') return null;
        try {
            return JSON.parse(Buffer.from(str, 'base64').toString('utf-8'));
        } catch {
            return null;
        }
    };

    return {
        type: 'rich',
        messageType: rich.messageType ?? null,
        unifiedResponse: rich.unifiedResponse
            ? safeParseBase64Json(rich.unifiedResponse)
            : null,
        submessages: Array.isArray(rich.submessages) ? rich.submessages : [],
        contextInfo: rich.contextInfo ?? null,
        originalRecipientMetadata: rich.originalRecipientMetadata
            ? safeParseBase64Json(rich.originalRecipientMetadata)
            : null,
        raw: rich
    };
};

export const isRichMessage = (message) => parseRichMessage(message) !== null;

export const getRichSubmessageType = (submessage) => {
    if (!submessage || typeof submessage !== 'object') return null;
    const keys = Object.keys(submessage);
    if (!keys.length) return null;
    return keys[0];
};

export default {
    SUBMESSAGE_TYPES,
    buildRichMessageContent,
    buildUnifiedResponseContent,
    buildRichTextMessage,
    buildRichMarkdownMessage,
    buildRichCodeMessage,
    buildRichTableMessage,
    buildRichListMessage,
    buildRichLatexMessage,
    buildRichImageMessage,
    buildRichPollMessage,
    buildRichInteractiveMessage,
    buildRichFlowMessage,
    parseRichMessage,
    isRichMessage,
    getRichSubmessageType
};
