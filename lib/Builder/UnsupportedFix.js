import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class ViewOnceFix {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
    }

    async sendImage(url, caption = '') {
        return await this.sock.sendMessage(this.jid, {
            image: { url: url },
            caption: caption,
            viewOnce: true
        });
    }

    async sendVideo(url, caption = '') {
        return await this.sock.sendMessage(this.jid, {
            video: { url: url },
            caption: caption,
            viewOnce: true
        });
    }
}

export class EphemeralFix {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.text = '';
        this.duration = 86400;
    }
    setText(text) { this.text = text; return this; }
    setDuration(seconds) { this.duration = seconds; return this; }
    async send() {
        return await this.sock.sendMessage(this.jid, 
            { text: this.text }, 
            { ephemeralExpiration: this.duration }
        );
    }
}

export class PollFix {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.name = '';
        this.options = [];
        this.selectableCount = 1;
    }
    setName(name) { this.name = name; return this; }
    addOption(opt) { this.options.push(opt); return this; }
    setSelectableCount(count) { this.selectableCount = count; return this; }
    async send() {
        if (!this.name || this.options.length < 2) throw new Error('Minimal 2 opsi');
        return await this.sock.sendMessage(this.jid, {
            poll: {
                name: this.name,
                values: this.options,
                selectableCount: this.selectableCount
            }
        });
    }
}

export class ButtonsV2Fix {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.text = '';
        this.footer = '';
        this.buttons = [];
    }
    setText(text) { this.text = text; return this; }
    setFooter(footer) { this.footer = footer; return this; }
    
    addQuickReply(displayText, id) {
        this.buttons.push({
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({ display_text: displayText, id: id })
        });
        return this;
    }

    addUrlButton(displayText, url) {
        this.buttons.push({
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({ display_text: displayText, url: url })
        });
        return this;
    }

    async send() {
        if (this.buttons.length === 0) throw new Error('Minimal 1 tombol');
        return await this.sock.sendMessage(this.jid, {
            text: this.text,
            footer: this.footer,
            buttons: this.buttons
        });
    }
}
