import { generateWAMessageFromContent, prepareWAMessageMedia } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class MenuBuilder {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = typeof jid === 'string' ? jid.trim() : jid;
        this.header = { title: '', subtitle: '', imageUrl: null };
        this.body = '';
        this.footer = '';
        this.buttons = [];
        this.singleSelect = null;
        this.cards = null;
    }

    setHeader(title, subtitle = '', imageUrl = null) {
        this.header = { title, subtitle, imageUrl };
        return this;
    }

    setBody(text) { this.body = text; return this; }
    setFooter(text) { this.footer = text; return this; }

    addButton(displayText, id, type = 'quick_reply') {
        this.buttons.push({
            name: type,
            buttonParamsJson: JSON.stringify({ display_text: displayText, id })
        });
        return this;
    }

    addSingleSelect(title, sections) {
        this.singleSelect = { title, sections };
        return this;
    }

    addCarousel(cards) {
        this.cards = cards;
        return this;
    }

    async send(quoted = null) {
        const s = this.sock;
        if (!s) throw new Error('Socket tidak ditemukan');
        const uploader = s.waUploadToServer || s.upload || s.mediaUpload;
        const isGroup = this.jid && this.jid.endsWith('@g.us');

        let interactiveContent = {};

        if (this.cards && this.cards.length > 0) {
            const builtCards = [];
            for (const c of this.cards) {
                let cardHeader = { title: c.title, hasMediaAttachment: false };
                if (c.image && uploader) {
                    const media = await prepareWAMessageMedia(
                        { image: typeof c.image === 'string' ? { url: c.image } : c.image },
                        { upload: uploader }
                    );
                    cardHeader = { title: c.title, hasMediaAttachment: true, imageMessage: media.imageMessage };
                }
                builtCards.push({
                    header: cardHeader,
                    body: { text: c.body },
                    footer: { text: c.footer || '' },
                    nativeFlowMessage: { buttons: (c.buttons || []).map(b => ({ name: b.name || 'quick_reply', buttonParamsJson: JSON.stringify(b.params || b) })) }
                });
            }
            interactiveContent = {
                body: { text: this.body },
                footer: { text: this.footer },
                carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.create({ cards: builtCards })
            };
        } else {
            const finalButtons = [...this.buttons];
            if (this.singleSelect) {
                finalButtons.push({
                    name: 'single_select',
                    buttonParamsJson: JSON.stringify(this.singleSelect)
                });
            }

            let headerObj = { title: this.header.title, subtitle: this.header.subtitle, hasMediaAttachment: false };
            if (this.header.imageUrl && uploader) {
                const media = await prepareWAMessageMedia(
                    { image: typeof this.header.imageUrl === 'string' ? { url: this.header.imageUrl } : this.header.imageUrl },
                    { upload: uploader }
                );
                headerObj = { title: this.header.title, subtitle: this.header.subtitle, hasMediaAttachment: true, imageMessage: media.imageMessage };
            }

            interactiveContent = {
                header: proto.Message.InteractiveMessage.Header.create(headerObj),
                body: { text: this.body },
                footer: { text: this.footer },
                nativeFlowMessage: {
                    buttons: finalButtons,
                    messageParamsJson: ''
                }
            };
        }

        const interactive = proto.Message.InteractiveMessage.create(interactiveContent);

        let payloads = isGroup 
            ? [{ interactiveMessage: interactive }, { viewOnceMessage: { message: { messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} }, interactiveMessage: interactive } } }]
            : [{ viewOnceMessage: { message: { messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} }, interactiveMessage: interactive } } }, { interactiveMessage: interactive }];

        let lastErr;
        for (const payload of payloads) {
            try {
                const msg = generateWAMessageFromContent(this.jid, payload, { userJid: s.user?.id || this.jid, quoted });
                await s.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
                return msg;
            } catch (e) { lastErr = e; }
        }
        throw lastErr;
    }
}
