import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class ButtonV2 {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.title = '';
        this.body = '';
        this.footer = '';
        this.buttons = [];
    }

    setTitle(t) { this.title = t; return this; }
    setBody(b) { this.body = b; return this; }
    setFooter(f) { this.footer = f; return this; }

    addButton(displayText, id, type = 'quick_reply') {
        this.buttons.push({
            name: type,
            buttonParamsJson: JSON.stringify({ display_text: displayText, id })
        });
        return this;
    }

    async send(quoted = null) {
        if (!this.buttons.length) throw new Error('Minimal 1 tombol');

        const interactive = proto.Message.InteractiveMessage.create({
            body: { text: this.body },
            footer: { text: this.footer },
            header: { title: this.title, hasMediaAttachment: false },
            nativeFlowMessage: { buttons: this.buttons, messageParamsJson: '' }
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
