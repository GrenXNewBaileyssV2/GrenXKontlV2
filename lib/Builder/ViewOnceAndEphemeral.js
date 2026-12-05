import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class ViewOnce {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.media = null;
        this.type = 'imageMessage'; // imageMessage, videoMessage, audioMessage
        this.caption = '';
        this.isV2 = false;
    }

    setMedia(type, url, caption = '') {
        this.type = type;
        this.media = { url };
        this.caption = caption;
        return this;
    }

    useV2() {
        this.isV2 = true;
        return this;
    }

    async send(quoted = null) {
        if (!this.media) throw new Error('Media belum di-set');
        const msgContent = { [this.type]: { url: this.media.url, caption: this.caption } };
        const wrapper = this.isV2 ? 'viewOnceMessageV2' : 'viewOnceMessage';
        
        const msg = generateWAMessageFromContent(this.jid, {
            [wrapper]: { message: msgContent }
        }, { userJid: this.sock.user?.id || this.jid, quoted });

        await this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
        return msg;
    }
}

export class Ephemeral {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.text = '';
        this.duration = 86400; // Default 1 hari
    }

    setText(text) { this.text = text; return this; }
    setDuration(seconds) { this.duration = seconds; return this; }

    async send(quoted = null) {
        return await this.sock.sendMessage(this.jid, 
            { text: this.text }, 
            { ephemeralExpiration: this.duration, quoted }
        );
    }
}
