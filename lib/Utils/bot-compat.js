let generateTableContent;
let generateListContent;
let generateCodeBlockContent;
let generateLatexContent;
let generateLatexImageContent;
let generateLatexInlineImageContent;
let generateMarkdownContent;
let generateRichHtmlContent;
let generateRichMessageContent;
let captureUnifiedResponse;
let generateUnifiedResponseContent;
let sendRichHtmlCore;
let composerLoaded = false;

async function loadComposer() {
    if (composerLoaded) return;
    composerLoaded = true;
    try {
        const mc = await import('./message-composer.js');
        generateTableContent = mc.generateTableContent || null;
        generateListContent = mc.generateListContent || null;
        generateCodeBlockContent = mc.generateCodeBlockContent || null;
        generateLatexContent = mc.generateLatexContent || null;
        generateLatexImageContent = mc.generateLatexImageContent || null;
        generateLatexInlineImageContent = mc.generateLatexInlineImageContent || null;
        generateMarkdownContent = mc.generateMarkdownContent || null;
        generateRichHtmlContent = mc.generateRichHtmlContent || null;
        generateRichMessageContent = mc.generateRichMessageContent || null;
        captureUnifiedResponse = mc.captureUnifiedResponse || null;
        generateUnifiedResponseContent = mc.generateUnifiedResponseContent || null;
        sendRichHtmlCore = mc.sendRichHtml || null;
    } catch {
        generateTableContent = null;
        generateListContent = null;
        generateCodeBlockContent = null;
        generateLatexContent = null;
        generateLatexImageContent = null;
        generateLatexInlineImageContent = null;
        generateMarkdownContent = null;
        generateRichHtmlContent = null;
        generateRichMessageContent = null;
        captureUnifiedResponse = null;
        generateUnifiedResponseContent = null;
        sendRichHtmlCore = null;
    }
}

export class AutoReplyHandler {
    constructor(sendMessage, sendPresence, options = {}) {
        this.rules = new Map();
        this.cooldowns = new Map();
        this.globalCooldown = new Map();
        this.sendMessage = sendMessage;
        this.sendPresence = sendPresence;
        this.options = {
            globalCooldown: options.globalCooldown ?? 1000,
            simulateTyping: options.simulateTyping ?? false,
            typingDuration: options.typingDuration ?? 1000,
            multiMatch: options.multiMatch ?? false,
            onReply: options.onReply ?? (() => {}),
            onError: options.onError ?? (() => {})
        };
    }

    generateId() {
        return `ar_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    }

    addRule(rule) {
        const fullRule = {
            ...rule,
            id: rule.id ?? this.generateId(),
            active: rule.active ?? true,
            priority: rule.priority ?? 0
        };
        if (!fullRule.keywords && !fullRule.pattern && !fullRule.exactMatch) {
            throw new Error('Rule must have keywords, pattern, or exactMatch');
        }
        this.rules.set(fullRule.id, fullRule);
        return fullRule;
    }

    removeRule(id) {
        return this.rules.delete(id);
    }

    getRules() {
        return Array.from(this.rules.values());
    }

    getRule(id) {
        return this.rules.get(id);
    }

    setRuleActive(id, active) {
        const rule = this.rules.get(id);
        if (!rule) return false;
        rule.active = active;
        return true;
    }

    clearRules() {
        this.rules.clear();
    }

    checkCooldown(ruleId, jid) {
        const last = this.cooldowns.get(`${ruleId}:${jid}`) ?? 0;
        return Date.now() > last;
    }

    checkGlobalCooldown(jid) {
        const last = this.globalCooldown.get(jid) ?? 0;
        return Date.now() - last > this.options.globalCooldown;
    }

    setCooldown(ruleId, jid, cooldown) {
        this.cooldowns.set(`${ruleId}:${jid}`, Date.now() + cooldown);
        this.globalCooldown.set(jid, Date.now());
    }

    matchRule(text, rule) {
        if (!rule.active) return null;
        if (rule.exactMatch && text.toLowerCase() === rule.exactMatch.toLowerCase()) {
            return [text];
        }
        if (rule.keywords?.length) {
            const lower = text.toLowerCase();
            for (const kw of rule.keywords) {
                if (lower.includes(kw.toLowerCase())) return [kw];
            }
        }
        if (rule.pattern) return text.match(rule.pattern);
        return null;
    }

    isJidAllowed(jid, rule) {
        const isGroup = jid.endsWith('@g.us');
        if (jid.endsWith('@newsletter')) return false;
        if (rule.groupsOnly && !isGroup) return false;
        if (rule.privateOnly && isGroup) return false;
        if (rule.allowedJids?.length && !rule.allowedJids.includes(jid)) return false;
        if (rule.blockedJids?.includes(jid)) return false;
        return true;
    }

    async processMessage(message) {
        const content = message.message;
        if (!content) return false;
        const text =
            content.conversation ||
            content.extendedTextMessage?.text ||
            content.imageMessage?.caption ||
            content.videoMessage?.caption ||
            content.documentMessage?.caption ||
            content.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson ||
            content.buttonsResponseMessage?.selectedDisplayText ||
            content.listResponseMessage?.singleSelectReply?.selectedRowId ||
            content.templateButtonReplyMessage?.selectedDisplayText ||
            '';
        if (!text) return false;
        const jid = message.key?.remoteJid;
        if (!jid || !this.checkGlobalCooldown(jid)) return false;

        const sorted = Array.from(this.rules.values())
            .filter((r) => r.active)
            .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

        let matched = false;
        for (const rule of sorted) {
            if (!this.isJidAllowed(jid, rule)) continue;
            if (rule.cooldown && !this.checkCooldown(rule.id, jid)) continue;
            const match = this.matchRule(text, rule);
            if (!match) continue;
            try {
                const response =
                    typeof rule.response === 'function'
                        ? await rule.response(message, match)
                        : rule.response;
                if (this.options.simulateTyping && this.sendPresence) {
                    await this.sendPresence(jid, 'composing');
                    await new Promise((r) => setTimeout(r, this.options.typingDuration));
                    await this.sendPresence(jid, 'paused');
                }
                await this.sendMessage(
                    jid,
                    response,
                    rule.quoted ? { quoted: message } : undefined
                );
                if (rule.cooldown) this.setCooldown(rule.id, jid, rule.cooldown);
                this.options.onReply(rule, message, response);
                matched = true;
                if (!this.options.multiMatch) break;
            } catch (err) {
                this.options.onError(err, rule, message);
            }
        }
        return matched;
    }
}

export const createAutoReply = (sendMessage, sendPresence, options) =>
    new AutoReplyHandler(sendMessage, sendPresence, options);

const interactive = (name, params) => ({
    name,
    buttonParamsJson: JSON.stringify(params)
});

export function createMessageHelpers(sock) {
    const send = (jid, content, opts = {}) => sock.sendMessage(jid, content, opts);

    return {
        sendText: (jid, text, opts) => send(jid, { text }, opts),
        sendImage: (jid, image, caption = '', opts) => send(jid, { image, caption }, opts),
        sendVideo: (jid, video, caption = '', opts) => send(jid, { video, caption }, opts),
        sendAudio: (jid, audio, opts = {}) =>
            send(jid, { audio, mimetype: opts.mimetype || 'audio/mp4', ptt: !!opts.ptt }, opts),
        sendDocument: (jid, document, fileName, mimetype, opts) =>
            send(jid, { document, fileName, mimetype }, opts),
        sendSticker: (jid, sticker, opts) => send(jid, { sticker }, opts),
        sendLocation: (jid, degreesLatitude, degreesLongitude, opts) =>
            send(jid, { location: { degreesLatitude, degreesLongitude } }, opts),
        sendContact: (jid, contacts, opts) =>
            send(
                jid,
                {
                    contacts: {
                        displayName: contacts[0]?.fullName || contacts[0]?.displayName || 'Contact',
                        contacts
                    }
                },
                opts
            ),
        sendReaction: (jid, key, text) => send(jid, { react: { text, key } }),
        deleteMessage: (jid, key) => send(jid, { delete: key }),
        sendViewOnceImage: (jid, image, caption = '', opts) =>
            send(jid, { image, caption, viewOnce: true }, opts),
        sendViewOnceVideo: (jid, video, caption = '', opts) =>
            send(jid, { video, caption, viewOnce: true }, opts),
        sendPoll: (jid, name, values, selectableCount = 1, opts) =>
            send(jid, { poll: { name, values, selectableCount } }, opts),
        sendQuiz: (jid, name, values, answer, opts) =>
            send(
                jid,
                {
                    poll: {
                        name,
                        values,
                        selectableCount: 1,
                        type: 'QUIZ',
                        answer: { optionName: answer }
                    }
                },
                opts
            ),
        sendPollV4: (jid, poll, opts) => send(jid, { pollV4: poll }, opts),
        sendPollV5: (jid, poll, opts) => send(jid, { pollV5: poll }, opts),
        sendPollUpdate: (jid, pollUpdate, opts) => send(jid, { pollUpdate }, opts),
        sendPollResult: (jid, pollResult, opts) => send(jid, { pollResult }, opts),
        sendEvent: (jid, eventMessage, opts) => send(jid, { eventMessage }, opts),
        sendAlbum: (jid, albumMessage, opts) => send(jid, { albumMessage }, opts),
        sendProduct: (jid, productMessage, opts) => send(jid, { productMessage }, opts),
        sendCatalog: (jid, catalog, opts) => send(jid, { catalog }, opts),
        sendOrder: (jid, orderMessage, opts) => send(jid, { orderMessage }, opts),
        sendPayment: (jid, requestPaymentMessage, opts) =>
            send(jid, { requestPaymentMessage }, opts),
        sendInteractive: (jid, interactiveContent, opts) =>
            send(jid, { interactive: interactiveContent }, opts),
        sendButtons: (jid, buttons, opts) => send(jid, { buttons }, opts),
        sendList: (jid, list, opts) => send(jid, { list }, opts),
        sendTemplate: (jid, template, opts) => send(jid, { template }, opts),
        sendRich: (jid, rich, opts) => send(jid, { rich }, opts),
        sendViewOnce: (jid, viewOnce, opts) => send(jid, { viewOnce }, opts),
        sendGroupStatus: (jid, groupStatus, opts) => send(jid, { groupStatus }, opts),
        sendGroupLabel: (jid, groupLabel) => send(jid, { groupLabel }),
        sendFlow: (jid, flow, opts) =>
            send(
                jid,
                {
                    interactive: {
                        body: { text: flow.body || '' },
                        ...(flow.footer ? { footer: { text: flow.footer } } : {}),
                        ...(flow.header ? { header: flow.header } : {}),
                        nativeFlowMessage: {
                            buttons: [
                                interactive('flow', {
                                    flow_id: flow.flowId,
                                    flow_message_version: flow.version || '3',
                                    flow_cta: flow.cta || 'Buka',
                                    flow_action: flow.action || 'navigate',
                                    ...(flow.actionPayload
                                        ? { flow_action_payload: flow.actionPayload }
                                        : {}),
                                    ...(flow.token ? { flow_token: flow.token } : {})
                                })
                            ],
                            messageParamsJson: ''
                        }
                    }
                },
                opts
            ),
        sendQuickReplyButtons: (jid, text, buttons, opts = {}) =>
            sendQuickReplyButtons(sock, jid, text, buttons, opts),
        sendUrlButton: (jid, text, buttons, opts = {}) =>
            sendUrlButton(sock, jid, text, buttons, opts),
        sendCopyButton: (jid, text, copyCode, displayText, opts = {}) =>
            sendCopyButton(sock, jid, text, copyCode, displayText, opts),
        sendCallButton: (jid, text, phoneNumber, displayText, opts = {}) =>
            sendCallButton(sock, jid, text, phoneNumber, displayText, opts),
        sendMixedButtons: (jid, text, buttons, opts = {}) =>
            sendMixedButtons(sock, jid, text, buttons, opts),
        sendSingleSelect: (jid, text, selectTitle, sections, opts = {}) =>
            sendNativeFlow(
                sock,
                jid,
                text,
                [interactive('single_select', { title: selectTitle, sections })],
                opts
            ),
        sendMultiSelect: (jid, text, selectTitle, sections, opts = {}) =>
            sendNativeFlow(
                sock,
                jid,
                text,
                [interactive('multi_select', { title: selectTitle, sections })],
                opts
            ),
        sendCatalogButton: (jid, text, businessPhone, opts = {}) =>
            sendNativeFlow(
                sock,
                jid,
                text,
                [
                    interactive('cta_catalog', {
                        business_phone_number: businessPhone
                    })
                ],
                opts
            ),
        sendSendLocationButton: (jid, text, opts = {}) =>
            sendNativeFlow(sock, jid, text, [interactive('send_location', {})], opts),
        sendAddressButton: (jid, text, opts = {}) =>
            sendNativeFlow(sock, jid, text, [interactive('address_message', {})], opts),
        sendMpmButton: (jid, text, params = {}, opts = {}) =>
            sendNativeFlow(sock, jid, text, [interactive('mpm', params)], opts),
        sendListButton: (jid, content, opts) => sendListButton(sock, jid, content, opts),
        sendTable: (jid, title, headers, rows, opts) =>
            sendTable(sock, jid, title, headers, rows, opts),
        sendCodeBlock: (jid, code, opts) => sendCodeBlock(sock, jid, code, opts),
        sendLatex: (jid, opts, quoted) => sendLatex(sock, jid, opts, quoted),
        sendMarkdown: (jid, markdown, opts = {}) =>
            send(jid, { text: markdown, markdown: true }, opts),
        sendRichHtml: (jid, html, opts = {}) =>
            sendRichHtml(sock, jid, { html, ...opts }, opts.quoted),
        sendRichMessage: (jid, submessages, opts = {}) =>
            sendRichMessage(sock, jid, submessages, opts),
        sendUnifiedResponse: (jid, captured, quoted) =>
            sendUnifiedResponse(sock, jid, captured, quoted)
    };
}

const sendNativeFlow = (sock, jid, text, buttons, opts = {}) =>
    sock.sendMessage(
        jid,
        {
            text,
            footer: opts.footer,
            header: opts.header,
            interactiveButtons: buttons
        },
        opts
    );

export const sendQuickReplyButtons = (sock, jid, text, buttons, opts = {}) =>
    sock.sendMessage(
        jid,
        {
            text,
            footer: opts.footer,
            interactiveButtons: buttons.map((b) =>
                interactive('quick_reply', {
                    display_text: b.displayText,
                    id: b.id
                })
            )
        },
        opts
    );

export const sendUrlButton = (sock, jid, text, buttons, opts = {}) =>
    sock.sendMessage(
        jid,
        {
            text,
            footer: opts.footer,
            interactiveButtons: buttons.map((b) =>
                interactive('cta_url', {
                    display_text: b.displayText,
                    url: b.url,
                    merchant_url: b.merchantUrl || b.url
                })
            )
        },
        opts
    );

export const sendCopyButton = (sock, jid, text, copyCode, displayText = 'Salin', opts = {}) =>
    sock.sendMessage(
        jid,
        {
            text,
            footer: opts.footer,
            interactiveButtons: [
                interactive('cta_copy', {
                    display_text: displayText,
                    copy_code: copyCode
                })
            ]
        },
        opts
    );

export const sendCallButton = (sock, jid, text, phoneNumber, displayText = 'Telepon', opts = {}) =>
    sock.sendMessage(
        jid,
        {
            text,
            footer: opts.footer,
            interactiveButtons: [
                interactive('cta_call', {
                    display_text: displayText,
                    phone_number: phoneNumber
                })
            ]
        },
        opts
    );

export const sendMixedButtons = (sock, jid, text, buttons, opts = {}) => {
    const map = {
        reply: (b) =>
            interactive('quick_reply', { display_text: b.displayText, id: b.id }),
        url: (b) =>
            interactive('cta_url', {
                display_text: b.displayText,
                url: b.url,
                merchant_url: b.merchantUrl || b.url
            }),
        copy: (b) =>
            interactive('cta_copy', {
                display_text: b.displayText,
                copy_code: b.copyCode
            }),
        call: (b) =>
            interactive('cta_call', {
                display_text: b.displayText,
                phone_number: b.phoneNumber
            }),
        reminder: (b) => interactive('cta_reminder', { display_text: b.displayText }),
        cancel_reminder: (b) =>
            interactive('cta_cancel_reminder', { display_text: b.displayText }),
        location: (b) => interactive('send_location', {}),
        address: (b) => interactive('address_message', {}),
        catalog: (b) =>
            interactive('cta_catalog', { business_phone_number: b.businessPhone }),
        mpm: (b) => interactive('mpm', b.params || {}),
        flow: (b) =>
            interactive('flow', {
                flow_id: b.flowId,
                flow_message_version: b.version || '3',
                flow_cta: b.cta || 'Buka',
                flow_action: b.action || 'navigate',
                ...(b.actionPayload ? { flow_action_payload: b.actionPayload } : {}),
                ...(b.token ? { flow_token: b.token } : {})
            })
    };
    return sock.sendMessage(
        jid,
        {
            text,
            footer: opts.footer,
            interactiveButtons: buttons.map((b) => map[b.type]?.(b)).filter(Boolean)
        },
        opts
    );
};

export const sendListButton = (sock, jid, content, opts = {}) =>
    sock.sendMessage(
        jid,
        {
            text: content.text || content.description || '',
            footer: content.footer,
            title: content.title,
            buttonText: content.buttonText || 'Pilih',
            sections: content.sections
        },
        opts
    );

export const sendInteractiveMessage = (sock, jid, content, opts = {}) =>
    sock.sendMessage(jid, content, opts);

export const sendReminderButton = (sock, jid, text, buttons, opts = {}) =>
    sendQuickReplyButtons(sock, jid, text, buttons, opts);

export const sendLinkPreview = (sock, jid, text, opts = {}) =>
    sock.sendMessage(jid, { text, linkPreview: opts.linkPreview ?? null }, opts);

export const sendAlbumMessage = (sock, jid, albums, opts = {}) =>
    sock.sendMessage(jid, { album: albums }, opts);

export const sendTable = async (sock, jid, title, headers, rows, opts = {}) => {
    await loadComposer();
    if (!generateTableContent) throw new Error('generateTableContent tidak tersedia');
    const { message, messageId } = generateTableContent(title, headers, rows, opts.quoted, opts);
    return sock.relayMessage(jid, message, { messageId });
};

export const sendList = async (sock, jid, title, items, opts = {}) => {
    await loadComposer();
    if (!generateListContent) throw new Error('generateListContent tidak tersedia');
    const { message, messageId } = generateListContent(title, items, opts.quoted, opts);
    return sock.relayMessage(jid, message, { messageId });
};

export const sendCodeBlock = async (sock, jid, code, opts = {}) => {
    await loadComposer();
    if (!generateCodeBlockContent) throw new Error('generateCodeBlockContent tidak tersedia');
    const { message, messageId } = generateCodeBlockContent(code, opts.quoted, opts);
    return sock.relayMessage(jid, message, { messageId });
};

export const sendMarkdown = async (sock, jid, markdown, opts = {}) => {
    await loadComposer();
    if (!generateMarkdownContent) {
        return sock.sendMessage(jid, { text: markdown }, opts);
    }
    const { message, messageId } = generateMarkdownContent(markdown, opts.quoted, opts);
    return sock.relayMessage(jid, message, { messageId });
};

export const sendLatex = async (sock, jid, options = {}, quoted) => {
    await loadComposer();
    if (!generateLatexContent) throw new Error('generateLatexContent tidak tersedia');
    const { message, messageId } = generateLatexContent(quoted, options);
    return sock.relayMessage(jid, message, { messageId });
};

export const sendLatexImage = async (sock, jid, options, uploadFn, renderFn, quoted) => {
    await loadComposer();
    if (!generateLatexImageContent) throw new Error('generateLatexImageContent tidak tersedia');
    const { message, messageId } = await generateLatexImageContent(
        quoted,
        options,
        uploadFn,
        renderFn
    );
    return sock.relayMessage(jid, message, { messageId });
};

export const sendLatexInlineImage = async (sock, jid, options, uploadFn, renderFn, quoted) => {
    await loadComposer();
    if (!generateLatexInlineImageContent) {
        throw new Error('generateLatexInlineImageContent tidak tersedia');
    }
    const { message, messageId } = await generateLatexInlineImageContent(
        quoted,
        options,
        uploadFn,
        renderFn
    );
    return sock.relayMessage(jid, message, { messageId });
};

export const sendRichMessage = async (sock, jid, submessages, opts = {}) => {
    await loadComposer();
    if (!generateRichMessageContent) throw new Error('generateRichMessageContent tidak tersedia');
    const { message, messageId } = generateRichMessageContent(
        submessages,
        opts.quoted,
        opts
    );
    return sock.relayMessage(jid, message, { messageId });
};

export const sendRichResponse = sendRichMessage;

export const sendUnifiedResponse = async (sock, jid, captured, quoted) => {
    await loadComposer();
    if (!generateUnifiedResponseContent) {
        throw new Error('generateUnifiedResponseContent tidak tersedia');
    }
    const { message, messageId } = generateUnifiedResponseContent(quoted, captured);
    return sock.relayMessage(jid, message, { messageId });
};

export const sendRichHtml = async (sock, jid, opts, quoted, relayOptions) => {
    await loadComposer();
    if (!sendRichHtmlCore) throw new Error('sendRichHtml tidak tersedia');
    return sendRichHtmlCore(sock, jid, opts, quoted, relayOptions);
};

export const captureUnifiedResponseFn = async (msg) => {
    await loadComposer();
    return captureUnifiedResponse ? captureUnifiedResponse(msg) : null;
};

export { captureUnifiedResponseFn as captureUnifiedResponse };

export default {
    AutoReplyHandler,
    createAutoReply,
    createMessageHelpers,
    sendQuickReplyButtons,
    sendUrlButton,
    sendCopyButton,
    sendCallButton,
    sendMixedButtons,
    sendListButton,
    sendInteractiveMessage,
    sendReminderButton,
    sendLinkPreview,
    sendAlbumMessage,
    sendTable,
    sendList,
    sendCodeBlock,
    sendMarkdown,
    sendLatex,
    sendLatexImage,
    sendLatexInlineImage,
    sendRichMessage,
    sendRichResponse,
    sendUnifiedResponse,
    sendRichHtml,
    captureUnifiedResponse: captureUnifiedResponseFn
};
