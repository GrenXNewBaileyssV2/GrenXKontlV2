import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class VCard {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.contacts = [];
    }

    addContact(name, phone) {
        const waid = phone.replace(/[^0-9]/g, '');
        const vcard = 'BEGIN:VCARD\n'
            + 'VERSION:3.0\n'
            + 'FN:' + name + '\n'
            + 'ORG:;\n'
            + 'TEL;type=CELL;type=VOICE;waid=' + waid + ':+' + waid + '\n'
            + 'END:VCARD';
        this.contacts.push({ displayName: name, vcard: vcard });
        return this;
    }

    async send() {
        if (this.contacts.length === 0) throw new Error('Minimal 1 kontak');
        
        const content = this.contacts.length === 1 
            ? { displayName: this.contacts[0].displayName, vcard: this.contacts[0].vcard }
            : { displayName: 'Daftar Kontak', contacts: this.contacts };

        const type = this.contacts.length === 1 ? 'contactMessage' : 'contactsArrayMessage';
        
        const msg = generateWAMessageFromContent(this.jid, {
            [type]: content
        }, { userJid: this.sock.user?.id || this.jid });

        return await this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
    }
}
