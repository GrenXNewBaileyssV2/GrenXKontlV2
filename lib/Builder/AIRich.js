import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class AIRich {
    constructor(sock) {
        this.sock = sock;
        this.title = '';
        this.footer = '';
        this.suggests = [];
        this.tip = '';
        this.text = '';
    }

    setTitle(title) { this.title = title; return this; }
    setFooter(footer) { this.footer = footer; return this; }
    
    addSuggest(suggest) {
        if (Array.isArray(suggest)) {
            this.suggests.push(...suggest);
        } else {
            this.suggests.push(suggest);
        }
        return this;
    }

    addTip(tip) { this.tip = tip; return this; }
    addText(text) { this.text = text; return this; }

    async send(jid) {
        const buttons = this.suggests.map((s, i) => ({
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({ display_text: s, id: 'suggest_' + i })
        }));

        let bodyText = this.text;
        if (this.tip) bodyText += '\n\n_Tip: ' + this.tip + '_';

        const interactive = proto.Message.InteractiveMessage.create({
            header: { title: this.title, hasMediaAttachment: false },
            body: { text: bodyText },
            footer: { text: this.footer },
            nativeFlowMessage: { buttons: buttons, messageParamsJson: '' }
        });

        const msg = generateWAMessageFromContent(jid, {
            viewOnceMessage: {
                message: {
                    messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} },
                    interactiveMessage: interactive
                }
            }
        }, { userJid: this.sock.user?.id || jid });

        return await this.sock.relayMessage(jid, msg.message, { messageId: msg.key.id });
    }
}
