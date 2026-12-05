import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class ViewOnceFix {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
    }

    async sendMedia(type, url, caption = '') {
        const payload = {
            [type]: { url: url },
            caption: caption,
            viewOnce: true
        };
        return await this.sock.sendMessage(this.jid, payload);
    }
}

export class PollFix {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.name = '';
        this.options = [];
    }

    setName(name) { this.name = name; return this; }
    addOption(opt) { this.options.push({ optionName: opt }); return this; }

    async send() {
        if (!this.name || this.options.length < 2) throw new Error('Nama dan minimal 2 opsi wajib diisi');
        
        const msg = generateWAMessageFromContent(this.jid, {
            pollCreationMessage: {
                name: this.name,
                options: this.options,
                selectableOptionsCount: 1
            }
        }, { userJid: this.sock.user?.id || this.jid });

        await this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
}
