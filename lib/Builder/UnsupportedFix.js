import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';
import * as protobuf from 'protobufjs';

const proto = WAProto.proto || WAProto.default || WAProto;

const resolveSock = (s) => {
    if (s && typeof s.sendMessage === 'function') return s;
    const globals = [
        typeof sock !== 'undefined' ? sock : null,
        typeof client !== 'undefined' ? client : null,
        typeof Gren !== 'undefined' ? Gren : null,
        typeof conn !== 'undefined' ? conn : null,
        global.sock, global.client, global.Gren, global.conn
    ];
    for (const g of globals) {
        if (g && typeof g.sendMessage === 'function') return g;
    }
    return null;
};

const injectViewOnceProto = () => {
    try {
        if (!proto) return;

        // 1. Inject ViewOnceMessage
        if (!proto.lookupTypeOrEnum('ViewOnceMessage')) {
            const ViewOnceMessage = new protobuf.Type('ViewOnceMessage')
                .add(new protobuf.Field('message', 1, 'Message'));
            proto.add(ViewOnceMessage);
        }
        if (proto.lookupTypeOrEnum('Message') && proto.lookupTypeOrEnum('Message').fields && !proto.lookupTypeOrEnum('Message').fields.viewOnceMessage) {
            proto.lookupTypeOrEnum('Message').add(new protobuf.Field('viewOnceMessage', 37, 'ViewOnceMessage'));
        }

        // 2. Inject ViewOnceMessageV2
        if (!proto.lookupTypeOrEnum('ViewOnceMessageV2')) {
            const ViewOnceMessageV2 = new protobuf.Type('ViewOnceMessageV2')
                .add(new protobuf.Field('message', 1, 'Message'));
            proto.add(ViewOnceMessageV2);
        }
        if (proto.lookupTypeOrEnum('Message') && proto.lookupTypeOrEnum('Message').fields && !proto.lookupTypeOrEnum('Message').fields.viewOnceMessageV2) {
            proto.lookupTypeOrEnum('Message').add(new protobuf.Field('viewOnceMessageV2', 41, 'ViewOnceMessageV2'));
        }
        
        // 3. Inject ViewOnceMessageV2Extension (Penting untuk WhatsApp versi baru)
        if (!proto.lookupTypeOrEnum('ViewOnceMessageV2Extension')) {
            const ViewOnceMessageV2Extension = new protobuf.Type('ViewOnceMessageV2Extension')
                .add(new protobuf.Field('message', 1, 'Message'));
            proto.add(ViewOnceMessageV2Extension);
        }
        if (proto.lookupTypeOrEnum('Message') && proto.lookupTypeOrEnum('Message').fields && !proto.lookupTypeOrEnum('Message').fields.viewOnceMessageV2Extension) {
            proto.lookupTypeOrEnum('Message').add(new protobuf.Field('viewOnceMessageV2Extension', 53, 'ViewOnceMessageV2Extension'));
        }

    } catch (e) {
        console.log('Inject ViewOnce Error:', e.message);
    }
};

// Panggil fungsi inject dengan aman
injectViewOnceProto();

export class ViewOnceFix {
    constructor(sock, jid) {
        this.sock = resolveSock(sock);
        this.jid = jid;
    }

    async sendImage(url, caption = '') {
        if (!this.sock) throw new Error('Socket tidak ditemukan');
        return await this.sock.sendMessage(this.jid, {
            image: { url: url },
            caption: caption,
            viewOnce: true
        });
    }
}

export class EphemeralFix {
    constructor(sock, jid) {
        this.sock = resolveSock(sock);
        this.jid = jid;
        this.text = '';
        this.duration = 86400;
    }
    setText(text) { this.text = text; return this; }
    setDuration(seconds) { this.duration = seconds; return this; }
    async send() {
        if (!this.sock) throw new Error('Socket tidak ditemukan');
        return await this.sock.sendMessage(this.jid, 
            { text: this.text }, 
            { ephemeralExpiration: this.duration }
        );
    }
}

export class PollFix {
    constructor(sock, jid) {
        this.sock = resolveSock(sock);
        this.jid = jid;
        this.name = '';
        this.options = [];
        this.selectableCount = 1;
    }
    setName(name) { this.name = name; return this; }
    addOption(opt) { this.options.push(opt); return this; }
    setSelectableCount(count) { this.selectableCount = count; return this; }
    async send() {
        if (!this.sock) throw new Error('Socket tidak ditemukan');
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
        this.sock = resolveSock(sock);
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
        if (!this.sock) throw new Error('Socket tidak ditemukan');
        if (this.buttons.length === 0) throw new Error('Minimal 1 tombol');
        
        try {
            // Pastikan InteractiveMessage tersedia di proto
            const InteractiveMessage = proto.lookupTypeOrEnum('InteractiveMessage');
            if (!InteractiveMessage) throw new Error("InteractiveMessage tidak ditemukan di proto");

            const interactive = InteractiveMessage.create({
                body: { text: this.text },
                footer: { text: this.footer },
                nativeFlowMessage: {
                    buttons: this.buttons,
                    messageParamsJson: ''
                }
            });

            // Bungkus dalam viewOnceMessageV2Extension atau viewOnceMessage
            const msg = generateWAMessageFromContent(this.jid, {
                viewOnceMessage: {
                    message: {
                        messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} },
                        interactiveMessage: interactive
                    }
                }
            }, { userJid: this.sock.user?.id || this.jid });

            return await this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
        } catch (error) {
            console.error("Gagal mengirim tombol:", error.message);
            throw error;
        }
    }
}
