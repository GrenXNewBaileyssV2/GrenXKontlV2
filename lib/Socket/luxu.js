import { proto } from '../../WAProto/index.js'
import * as Utils from '../Utils/index.js'
import crypto from 'crypto'

export default class imup {
    constructor(utils, waUploadToServer, relayMessageFn) {
        this.utils = utils
        this.relayMessage = relayMessageFn
        this.waUploadToServer = waUploadToServer
    }

    detectType(content) {
        if (!content || typeof content !== 'object') return null

        // === Tipe yang sudah ada ===
        if (content.requestPaymentMessage || content.requestPaymentFrom) return 'PAYMENT'
        if (content.productMessage) return 'PRODUCT'
        if (content.catalog || content.catalogMessage) return 'CATALOG'
        if (content.albumMessage) return 'ALBUM'
        if (content.eventMessage) return 'EVENT'
        if (content.pollResultMessage || content.pollResult) return 'POLL_RESULT'
        if (content.pollUpdateMessage || content.pollUpdate) return 'POLL_UPDATE'
        if (content.pollCreationMessageV4 || content.pollV4) return 'POLL_V4'
        if (content.pollCreationMessageV5 || content.pollV5) return 'POLL_V5'
        if (content.pollCreationMessageV6 || content.pollV6) return 'POLL_V6'
        if (content.pollCreationMessage || content.pollCreationMessageV2 || content.pollCreationMessageV3 || content.poll) return 'POLL'
        if (content.orderMessage || content.orderText) return 'ORDER'
        if (content.groupStatus) return 'GROUP_STATUS'
        if (content.groupLabel) return 'GROUP_LABEL'
        if (content.interactive) return 'INTERACTIVE'
        if (content.interactiveButtons) return 'INTERACTIVE_BUTTONS'
        if (content.buttons) return 'BUTTONS'
        if (content.list) return 'LIST'
        if (content.template) return 'TEMPLATE'
        if (content.templateButtons) return 'TEMPLATE_BUTTONS'
        if (content.nativeFlow) return 'NATIVE_FLOW'
        if (content.cards) return 'CAROUSEL'
        if (content.rich) return 'RICH'
        if (content.viewOnce) return 'VIEW_ONCE'
        if (content.sticker) return 'STICKER'
        if (content.stickers) return 'STICKER_PACK'
        if (content.location) return 'LOCATION'
        if (content.contact) return 'CONTACT'

        // === Tipe baru yang perlu didukung ===
        if (content.delete) return 'DELETE'
        if (content.react) return 'REACT'
        if (content.forward) return 'FORWARD'
        if (content.pin) return 'PIN'
        if (content.keep) return 'KEEP'
        if (content.edit) return 'EDIT'
        if (content.ptv) return 'PTV'
        if (content.sharePhoneNumber) return 'SHARE_PHONE'
        if (content.requestPhoneNumber) return 'REQUEST_PHONE'
        if (content.limitSharing) return 'LIMIT_SHARING'
        if (content.groupInvite) return 'GROUP_INVITE'
        if (content.song) return 'SONG'
        if (content.music) return 'MUSIC'
        if (content.splitPayment) return 'SPLIT_PAYMENT'
        if (content.splitPaymentUpdate) return 'SPLIT_PAYMENT_UPDATE'
        if (content.paymentReminder) return 'PAYMENT_REMINDER'
        if (content.paymentInviteServiceType) return 'PAYMENT_INVITE'
        if (content.richLink) return 'RICH_LINK'
        if (content.flowReply) return 'FLOW_REPLY'
        if (content.buttonReply) return 'BUTTON_REPLY'
        if (content.listReply) return 'LIST_REPLY'
        if (content.pollCreationOptionImageMessage) return 'POLL_OPTION_IMAGE'
        if (content.spoiler) return 'SPOILER'
        if (content.ephemeral) return 'EPHEMERAL'
        if (content.interactiveAsTemplate) return 'INTERACTIVE_AS_TEMPLATE'
        if (content.isLottie) return 'LOTTIE'
        if (content.statusLinkPreview) return 'STATUS_LINK_PREVIEW'
        if (content.disappearingMessagesInChat) return 'DISAPPEARING'
        if (content.messageAssociation) return 'MESSAGE_ASSOCIATION'
        if (content.quote) return 'QUOTE'
        if (content.reaction) return 'REACTION' // alias react
        if (content.raw) return 'RAW'

        return null
    }

    // === HANDLER LAMA (sudah ada) ===
    async handlePayment(content, jid, quoted) { /* ... sama ... */ }
    async handleProduct(content, jid, quoted) { /* ... sama ... */ }
    async handleCatalog(content, jid, quoted) { /* ... sama ... */ }
    async handleAlbum(content, jid, quoted) { /* ... sama ... */ }
    async handleEvent(content, jid, quoted) { /* ... sama ... */ }
    async handlePoll(content, jid, quoted) { /* ... sama ... */ }
    async handlePollV4(content, jid, quoted) { /* ... sama ... */ }
    async handlePollV5(content, jid, quoted) { /* ... sama ... */ }
    async handlePollResult(content, jid, quoted) { /* ... sama ... */ }
    async handlePollUpdate(content, jid, quoted) { /* ... sama ... */ }
    async handleOrderMessage(content, jid, quoted) { /* ... sama ... */ }
    async handleGroupStory(content, jid, quoted) { /* ... sama ... */ }
    async handleGbLabel(content, jid) { /* ... sama ... */ }
    async handleInteractive(content, jid, quoted) { /* ... sama ... */ }
    async handleButtons(content, jid, quoted) { /* ... sama ... */ }
    async handleList(content, jid, quoted) { /* ... sama ... */ }
    async handleTemplate(content, jid, quoted) { /* ... sama ... */ }
    async handleRich(content, jid, quoted) { /* ... sama ... */ }
    async handleViewOnce(content, jid, quoted) { /* ... sama ... */ }
    async handleSticker(content, jid, quoted) { /* ... sama ... */ }
    async handleLocation(content, jid, quoted) { /* ... sama ... */ }
    async handleContact(content, jid, quoted) { /* ... sama ... */ }

    // === HANDLER BARU ===

    async handlePollV6(content, jid, quoted) {
        const poll = content.pollV6 || content.pollCreationMessageV6 || content.poll
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { pollCreationMessageV6: poll },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePollOptionImage(content, jid, quoted) {
        const data = content.pollCreationOptionImageMessage
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { pollCreationOptionImageMessage: data },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleInteractiveButtons(content, jid, quoted) {
        // Format GrenX: { image, text, title, footer, interactiveButtons, messageParams }
        const data = content.interactiveButtons
        const messageContent = {
            image: content.image,
            video: content.video,
            document: content.document,
            text: content.text || '',
            title: content.title || '',
            footer: content.footer || '',
            interactiveButtons: Array.isArray(data) ? data : data.buttons,
            messageParams: content.messageParams || '{}'
        }
        const msg = await this.utils.generateWAMessage(jid, messageContent, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleNativeFlow(content, jid, quoted) {
        // Format Elaina: { nativeFlow: [...], text, footer, ... }
        const data = content.nativeFlow
        const messageContent = {
            text: content.text || '',
            footer: content.footer || '',
            title: content.title || '',
            caption: content.caption || '',
            image: content.image,
            video: content.video,
            document: content.document,
            thumbnail: content.thumbnail,
            nativeFlow: Array.isArray(data) ? data : data.buttons,
            flowName: content.flowName || 'mixed',
            offerText: content.offerText,
            offerUrl: content.offerUrl,
            offerCode: content.offerCode,
            offerExpiration: content.offerExpiration,
            optionText: content.optionText,
            optionTitle: content.optionTitle
        }
        const msg = await this.utils.generateWAMessage(jid, messageContent, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleCarousel(content, jid, quoted) {
        const data = content.cards
        const messageContent = {
            text: content.text || '',
            footer: content.footer || '',
            cards: Array.isArray(data) ? data : [data]
        }
        const msg = await this.utils.generateWAMessage(jid, messageContent, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleStickerPack(content, jid, quoted) {
        const data = content.stickers
        const msg = await this.utils.generateWAMessage(jid, {
            stickers: data
        }, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleDelete(content, jid, quoted) {
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                protocolMessage: {
                    key: content.delete,
                    type: proto.Message.ProtocolMessage.Type.REVOKE
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalAttributes: { edit: '7' } })
        return msg
    }

    async handleReact(content, jid, quoted) {
        const react = content.react || content.reaction
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                reactionMessage: {
                    key: react.key,
                    text: react.text || '',
                    senderTimestampMs: Date.now()
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleForward(content, jid, quoted) {
        const forward = content.forward
        const force = content.force || false
        const forwardedContent = this.utils.generateForwardMessageContent
            ? this.utils.generateForwardMessageContent(forward, force)
            : forward.message
        const msg = await this.utils.generateWAMessageFromContent(jid, forwardedContent, { quoted })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePin(content, jid, quoted) {
        const pin = content.pin
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                pinInChatMessage: {
                    key: pin,
                    type: content.type || 1,
                    senderTimestampMs: Date.now()
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalAttributes: { edit: '2' } })
        return msg
    }

    async handleKeep(content, jid, quoted) {
        const keep = content.keep
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                keepInChatMessage: {
                    key: keep,
                    keepType: content.type || 1,
                    timestampMs: Date.now()
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleEdit(content, jid, quoted) {
        const edit = content.edit
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                protocolMessage: {
                    key: edit,
                    editedMessage: content.message || content.editedMessage,
                    timestampMs: Date.now(),
                    type: proto.Message.ProtocolMessage.Type.MESSAGE_EDIT
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id, additionalAttributes: { edit: '1' } })
        return msg
    }

    async handlePtv(content, jid, quoted) {
        const msg = await this.utils.generateWAMessage(jid, {
            video: content.video,
            ptv: true
        }, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleSharePhone(content, jid, quoted) {
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { protocolMessage: { type: proto.Message.ProtocolMessage.Type.SHARE_PHONE_NUMBER } },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleRequestPhone(content, jid, quoted) {
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { requestPhoneNumberMessage: {} },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleLimitSharing(content, jid, quoted) {
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                protocolMessage: {
                    type: proto.Message.ProtocolMessage.Type.LIMIT_SHARING,
                    limitSharing: {
                        sharingLimited: content.limitSharing === true,
                        trigger: 1,
                        limitSharingSettingTimestamp: Date.now(),
                        initiatedByMe: true
                    }
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleGroupInvite(content, jid, quoted) {
        const gi = content.groupInvite
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                groupInviteMessage: {
                    inviteCode: gi.inviteCode,
                    inviteExpiration: gi.inviteExpiration,
                    caption: gi.text,
                    groupJid: gi.jid,
                    groupName: gi.subject
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleSong(content, jid, quoted) {
        const song = content.song
        const msg = await this.utils.generateWAMessage(jid, { song }, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleMusic(content, jid, quoted) {
        const music = content.music
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                musicMessage: {
                    title: music.title || 'Music',
                    artist: music.artist || '',
                    sourceUrl: music.sourceUrl,
                    thumbnailUrl: music.thumbnailUrl,
                    duration: music.duration || 0
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleSplitPayment(content, jid, quoted) {
        const sp = content.splitPayment
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                splitPaymentMessage: {
                    totalAmount: sp.totalAmount || 0,
                    currency: sp.currency || 'IDR',
                    participants: sp.participants || []
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleSplitPaymentUpdate(content, jid, quoted) {
        const spu = content.splitPaymentUpdate
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                splitPaymentUpdateMessage: {
                    paymentId: spu.paymentId,
                    status: spu.status || 'PENDING'
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePaymentReminder(content, jid, quoted) {
        const pr = content.paymentReminder
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                paymentReminderMessage: {
                    amount: pr.amount || 0,
                    currency: pr.currency || 'IDR',
                    dueDate: pr.dueDate || Date.now(),
                    note: pr.note || ''
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePaymentInvite(content, jid, quoted) {
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                paymentInviteMessage: {
                    expiryTimestamp: Date.now(),
                    serviceType: content.paymentInviteServiceType
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleRichLink(content, jid, quoted) {
        const rl = content.richLink
        const msg = await this.utils.generateWAMessage(jid, { richLink: rl }, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleFlowReply(content, jid, quoted) {
        const fr = content.flowReply
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                interactiveResponseMessage: {
                    body: {
                        format: fr.format || proto.Message.InteractiveResponseMessage.Body.Format.DEFAULT,
                        text: fr.text
                    },
                    nativeFlowResponseMessage: {
                        name: fr.name,
                        paramsJson: fr.paramsJson || '{}',
                        version: fr.version || 1
                    }
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleButtonReply(content, jid, quoted) {
        const br = content.buttonReply
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                buttonsResponseMessage: {
                    selectedButtonId: br.id,
                    selectedDisplayText: br.displayText,
                    type: proto.Message.ButtonsResponseMessage.Type.DISPLAY_TEXT
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleListReply(content, jid, quoted) {
        const lr = content.listReply
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                listResponseMessage: {
                    description: lr.description,
                    listType: proto.Message.ListResponseMessage.ListType.SINGLE_SELECT,
                    singleSelectReply: { selectedRowId: lr.id },
                    title: lr.title
                }
            },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleSpoiler(content, jid, quoted) {
        const msg = await this.utils.generateWAMessage(jid, content, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleEphemeral(content, jid, quoted) {
        const msg = await this.utils.generateWAMessage(jid, content, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleInteractiveAsTemplate(content, jid, quoted) {
        const msg = await this.utils.generateWAMessage(jid, content, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleLottie(content, jid, quoted) {
        const msg = await this.utils.generateWAMessage(jid, content, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleStatusLinkPreview(content, jid, quoted) {
        const msg = await this.utils.generateWAMessage(jid, content, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleDisappearing(content, jid, quoted) {
        const value = content.disappearingMessagesInChat
        const msg = await this.utils.generateWAMessage(jid, { disappearingMessagesInChat: value }, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleMessageAssociation(content, jid, quoted) {
        const msg = await this.utils.generateWAMessage(jid, content, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleTemplateButtons(content, jid, quoted) {
        const tb = content.templateButtons
        const msg = await this.utils.generateWAMessage(jid, {
            text: content.text || '',
            caption: content.caption || '',
            title: content.title || '',
            footer: content.footer || '',
            templateButtons: tb,
            image: content.image,
            video: content.video,
            document: content.document
        }, {
            quoted,
            upload: this.waUploadToServer
        })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleRaw(content, jid, quoted) {
        const msg = await this.utils.generateWAMessageFromContent(jid, content.raw, { quoted })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }
}
