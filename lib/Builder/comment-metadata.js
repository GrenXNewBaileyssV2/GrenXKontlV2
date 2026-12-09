import { generateWAMessageFromContent } from '../Utils/index.js';
import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

export class CommentMetadata {
    constructor(sock, jid) {
        this.sock = sock;
        this.jid = jid;
        this.replyCount = 999;
        this.parentMessageId = null;
        this.noSelfSync = false;
    }

    setReplyCount(count) {
        this.replyCount = count;
        return this;
    }

    setParentMessageId(id) {
        this.parentMessageId = id;
        return this;
    }

    setNoSelfSync(status) {
        this.noSelfSync = status;
        return this;
    }

    async send() {
        const content = {
            conversation: 'GrenX Comment',
            messageContextInfo: {
                deviceListMetadata: {},
                deviceListMetadataVersion: 2
            },
            commentMetadata: {
                replyCount: this.replyCount,
                commentParentKey: {
                    remoteJid: this.jid,
                    fromMe: true,
                    id: this.parentMessageId || ('3EB0' + Math.random().toString(36).substring(2, 18).toUpperCase()),
                    participant: this.jid
                }
            }
        };

        const msg = generateWAMessageFromContent(this.jid, content, {
            userJid: this.sock.user?.id || this.jid
        });

        return await this.sock.relayMessage(this.jid, msg.message, {
            messageId: msg.key.id,
            noSelfSync: this.noSelfSync
        });
    }
}

export async function sendCommentMetadata(sock, jid, options = {}) {
    return new CommentMetadata(sock, jid)
        .setReplyCount(options.replyCount || 999)
        .setParentMessageId(options.parentMessageId)
        .setNoSelfSync(options.noSelfSync || false)
        .send();
}
