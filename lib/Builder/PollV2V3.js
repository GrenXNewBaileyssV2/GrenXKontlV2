import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class Poll {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.name = '';
        this.options = [];
        this.selectableCount = 1;
        this.version = 3; // Default V3 (grup/personal)
    }

    setName(name) { this.name = name; return this; }
    addOption(optionName) { this.options.push({ optionName }); return this; }
    setSelectableCount(count) { this.selectableCount = count; return this; }
    setVersion(v) { this.version = v; return this; } // 2 atau 3

    async send(quoted = null) {
        if (!this.name || this.options.length < 2) throw new Error('Poll butuh nama dan minimal 2 opsi');

        const pollType = this.version === 2 ? 'pollCreationMessageV2' : 'pollCreationMessageV3';
        
        const msg = generateWAMessageFromContent(this.jid, {
            [pollType]: {
                name: this.name,
                options: this.options,
                selectableOptionsCount: this.selectableCount
            }
        }, { userJid: this.sock.user?.id || this.jid, quoted });

        await this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
}
