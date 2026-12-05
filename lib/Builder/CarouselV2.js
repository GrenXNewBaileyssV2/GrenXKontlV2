import { generateWAMessageFromContent, prepareWAMessageMedia } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class CarouselV2 {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.text = '';
        this.footer = '';
        this.cards = [];
    }

    setText(t) { this.text = t; return this; }
    setFooter(f) { this.footer = f; return this; }

    addCard({ image, title, body, footer, buttons }) {
        this.cards.push({ image, title, body, footer, buttons: buttons || [] });
        return this;
    }

    async send(quoted = null) {
        const cards = [];
        for (const c of this.cards) {
            let header = { title: c.title, hasMediaAttachment: false };
            if (c.image) {
                const media = await prepareWAMessageMedia(
                    { image: typeof c.image === 'string' ? { url: c.image } : c.image },
                    { upload: this.sock.waUploadToServer }
                );
                header = { title: c.title, hasMediaAttachment: true, imageMessage: media.imageMessage };
            }
            cards.push({
                header,
                body: { text: c.body },
                footer: { text: c.footer },
                nativeFlowMessage: {
                    buttons: (c.buttons || []).map(b => ({
                        name: b.name || 'quick_reply',
                        buttonParamsJson: JSON.stringify(b.params || b)
                    }))
                }
            });
        }

        const interactive = proto.Message.InteractiveMessage.create({
            body: { text: this.text },
            footer: { text: this.footer },
            carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.create({ cards })
        });

        const payloads = [
            {
                viewOnceMessage: {
                    message: {
                        messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} },
                        interactiveMessage: interactive
                    }
                }
            },
            { interactiveMessage: interactive }
        ];

        let lastErr;
        for (const payload of payloads) {
            try {
                const msg = generateWAMessageFromContent(this.jid, payload, {
                    userJid: this.sock.user?.id || this.jid,
                    quoted
                });
                await this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
                return msg;
            } catch (e) { lastErr = e; }
        }
        throw lastErr;
    }
}
