import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class InteractiveV2 {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.headerTitle = '';
        this.headerSubtitle = '';
        this.body = '';
        this.footer = '';
        this.buttons = [];
    }

    setHeader(title, subtitle = '') {
        this.headerTitle = title;
        this.headerSubtitle = subtitle;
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

    async send(quoted = null) {
        const interactive = proto.Message.InteractiveMessage.create({
            header: proto.Message.InteractiveMessage.Header.create({
                title: this.headerTitle,
                subtitle: this.headerSubtitle,
                hasMediaAttachment: false
            }),
            body: { text: this.body },
            footer: { text: this.footer },
            nativeFlowMessage: {
                buttons: this.buttons,
                messageParamsJson: ''
            }
        });

        const msg = generateWAMessageFromContent(this.jid, {
            viewOnceMessage: {
                message: {
                    messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} },
                    interactiveMessage: interactive
                }
            }
        }, { userJid: this.sock.user?.id || this.jid, quoted });

        await this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
}
