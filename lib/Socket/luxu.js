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
        if (content.requestPaymentMessage) return 'PAYMENT'
        if (content.productMessage) return 'PRODUCT'
        if (content.catalog || content.catalogMessage) return 'CATALOG'
        if (content.albumMessage) return 'ALBUM'
        if (content.eventMessage) return 'EVENT'
        if (content.pollResultMessage || content.pollResult) return 'POLL_RESULT'
        if (content.pollUpdateMessage || content.pollUpdate) return 'POLL_UPDATE'
        if (content.pollCreationMessageV4 || content.pollV4) return 'POLL_V4'
        if (content.pollCreationMessageV5 || content.pollV5) return 'POLL_V5'
        if (content.pollCreationMessage || content.pollCreationMessageV2 || content.pollCreationMessageV3 || content.poll) return 'POLL'
        if (content.orderMessage) return 'ORDER'
        if (content.groupStatus) return 'GROUP_STATUS'
        if (content.groupLabel) return 'GROUP_LABEL'
        if (content.interactive) return 'INTERACTIVE'
        if (content.buttons) return 'BUTTONS'
        if (content.list) return 'LIST'
        if (content.template) return 'TEMPLATE'
        if (content.rich) return 'RICH'
        if (content.viewOnce) return 'VIEW_ONCE'
        if (content.sticker) return 'STICKER'
        if (content.location) return 'LOCATION'
        if (content.contact) return 'CONTACT'
        return null
    }

    async handlePayment(content, jid, quoted) {
        const data = content.requestPaymentMessage
        let notes = {}
        if (data.sticker?.stickerMessage) {
            notes = {
                stickerMessage: {
                    ...data.sticker.stickerMessage,
                    contextInfo: {
                        stanzaId: quoted?.key?.id,
                        participant: quoted?.key?.participant || content.sender,
                        quotedMessage: quoted?.message
                    }
                }
            }
        } else if (data.note) {
            notes = {
                extendedTextMessage: {
                    text: data.note,
                    contextInfo: {
                        stanzaId: quoted?.key?.id,
                        participant: quoted?.key?.participant || content.sender,
                        quotedMessage: quoted?.message
                    }
                }
            }
        }
        const paymentContent = {
            requestPaymentMessage: proto.Message.RequestPaymentMessage.fromObject({
                expiryTimestamp: data.expiry || 0,
                amount1000: data.amount || 0,
                currencyCodeIso4217: data.currency || 'IDR',
                requestFrom: data.from || '0@s.whatsapp.net',
                noteMessage: notes,
                background: data.background ?? {
                    id: 'DEFAULT',
                    placeholderArgb: 0xfff0f0f0
                }
            })
        }
        const msg = await this.utils.generateWAMessageFromContent(jid, paymentContent, { quoted })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleProduct(content, jid, quoted) {
        const {
            title,
            description,
            thumbnail,
            productId,
            retailerId,
            url,
            body = '',
            footer = '',
            buttons = [],
            priceAmount1000 = null,
            currencyCode = 'IDR'
        } = content.productMessage
        let productImage
        if (Buffer.isBuffer(thumbnail)) {
            const { imageMessage } = await this.utils.generateWAMessageContent(
                { image: thumbnail },
                { upload: this.waUploadToServer }
            )
            productImage = imageMessage
        } else if (typeof thumbnail === 'object' && thumbnail?.url) {
            const { imageMessage } = await this.utils.generateWAMessageContent(
                { image: { url: thumbnail.url } },
                { upload: this.waUploadToServer }
            )
            productImage = imageMessage
        }
        const productContent = {
            viewOnceMessage: {
                message: {
                    interactiveMessage: {
                        body: { text: body },
                        footer: { text: footer },
                        header: {
                            title,
                            hasMediaAttachment: true,
                            productMessage: {
                                product: {
                                    productImage,
                                    productId,
                                    title,
                                    description,
                                    currencyCode,
                                    priceAmount1000,
                                    retailerId,
                                    url,
                                    productImageCount: 1
                                },
                                businessOwnerJid: '0@s.whatsapp.net'
                            }
                        },
                        nativeFlowMessage: { buttons }
                    }
                }
            }
        }
        const msg = await this.utils.generateWAMessageFromContent(jid, productContent, { quoted })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleCatalog(content, jid, quoted) {
        const data = content.catalog || content.catalogMessage || {}
        const { title = 'Katalog', description = '', thumbnail, buttons = [] } = data
        let productImage
        if (Buffer.isBuffer(thumbnail)) {
            const { imageMessage } = await this.utils.generateWAMessageContent(
                { image: thumbnail },
                { upload: this.waUploadToServer }
            )
            productImage = imageMessage
        } else if (typeof thumbnail === 'object' && thumbnail?.url) {
            const { imageMessage } = await this.utils.generateWAMessageContent(
                { image: { url: thumbnail.url } },
                { upload: this.waUploadToServer }
            )
            productImage = imageMessage
        }
        const catalogContent = {
            viewOnceMessage: {
                message: {
                    interactiveMessage: {
                        body: { text: description },
                        header: {
                            title,
                            hasMediaAttachment: !!productImage,
                            imageMessage: productImage
                        },
                        nativeFlowMessage: {
                            buttons:
                                buttons.length > 0
                                    ? buttons
                                    : [
                                        {
                                            name: 'cta_catalog',
                                            buttonParamsJson: JSON.stringify({
                                                business_phone_number: '',
                                                catalog_type: 'catalog_message'
                                            })
                                        }
                                    ],
                            messageParamsJson: '',
                            messageVersion: 1
                        }
                    }
                }
            }
        }
        const msg = await this.utils.generateWAMessageFromContent(jid, catalogContent, { quoted })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleAlbum(content, jid, quoted) {
        const array = content.albumMessage
        const album = await this.utils.generateWAMessageFromContent(
            jid,
            {
                messageContextInfo: {
                    messageSecret: crypto.randomBytes(32)
                },
                albumMessage: {
                    expectedImageCount: array.filter((a) => a.hasOwnProperty('image')).length,
                    expectedVideoCount: array.filter((a) => a.hasOwnProperty('video')).length
                }
            },
            {
                userJid: this.utils.generateMessageID().split('@')[0] + '@s.whatsapp.net',
                quoted,
                upload: this.waUploadToServer
            }
        )
        await this.relayMessage(jid, album.message, { messageId: album.key.id })
        for (const item of array) {
            const img = await this.utils.generateWAMessage(jid, item, {
                upload: this.waUploadToServer
            })
            img.message.messageContextInfo = {
                messageSecret: crypto.randomBytes(32),
                messageAssociation: {
                    associationType: 1,
                    parentMessageKey: album.key
                }
            }
            await this.relayMessage(jid, img.message, {
                messageId: img.key.id,
                quoted: {
                    key: {
                        remoteJid: album.key.remoteJid,
                        id: album.key.id,
                        fromMe: true,
                        participant: this.utils.generateMessageID().split('@')[0] + '@s.whatsapp.net'
                    },
                    message: album.message
                }
            })
        }
        return album
    }

    async handleEvent(content, jid, quoted) {
        const eventData = content.eventMessage
        const eventContent = {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2,
                        messageSecret: crypto.randomBytes(32),
                        supportPayload: JSON.stringify({
                            version: 2,
                            is_ai_message: true,
                            should_show_system_message: true,
                            ticket_id: crypto.randomBytes(16).toString('hex')
                        })
                    },
                    eventMessage: {
                        contextInfo: {
                            mentionedJid: [jid],
                            participant: jid,
                            remoteJid: 'status@broadcast',
                            forwardedNewsletterMessageInfo: {
                                newsletterName: 'WhatsApp',
                                newsletterJid: '120363421563597486@newsletter',
                                serverMessageId: 1
                            }
                        },
                        isCanceled: eventData.isCanceled || false,
                        name: eventData.name,
                        description: eventData.description,
                        location: eventData.location || {
                            degreesLatitude: 0,
                            degreesLongitude: 0,
                            name: 'Location'
                        },
                        joinLink: eventData.joinLink || '',
                        startTime:
                            typeof eventData.startTime === 'string'
                                ? parseInt(eventData.startTime)
                                : eventData.startTime || Date.now(),
                        endTime:
                            typeof eventData.endTime === 'string'
                                ? parseInt(eventData.endTime)
                                : eventData.endTime || Date.now() + 3600000,
                        extraGuestsAllowed: eventData.extraGuestsAllowed !== false
                    }
                }
            }
        }
        const msg = await this.utils.generateWAMessageFromContent(jid, eventContent, { quoted })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePoll(content, jid, quoted) {
        const poll = content.poll || content.pollCreationMessage || content.pollCreationMessageV2 || content.pollCreationMessageV3
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { pollCreationMessage: poll },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePollV4(content, jid, quoted) {
        const poll = content.pollV4 || content.pollCreationMessageV4
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { pollCreationMessageV4: poll },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePollV5(content, jid, quoted) {
        const poll = content.pollV5 || content.pollCreationMessageV5
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { pollCreationMessageV5: poll },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePollResult(content, jid, quoted) {
        const pollData = content.pollResultMessage || content.pollResult
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                pollResultSnapshotMessage: {
                    name: pollData.name,
                    pollVotes: (pollData.pollVotes || []).map((vote) => ({
                        optionName: vote.optionName,
                        optionVoteCount:
                            typeof vote.optionVoteCount === 'number'
                                ? vote.optionVoteCount.toString()
                                : vote.optionVoteCount
                    })),
                    contextInfo: {
                        isForwarded: true,
                        forwardingScore: 1,
                        forwardedNewsletterMessageInfo: {
                            newsletterName: pollData.newsletter?.newsletterName || 'Newsletter',
                            newsletterJid: pollData.newsletter?.newsletterJid || '120363399602691477@newsletter',
                            serverMessageId: 1000,
                            contentType: 'UPDATE'
                        }
                    }
                }
            },
            {
                userJid: this.utils.generateMessageID().split('@')[0] + '@s.whatsapp.net',
                quoted
            }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handlePollUpdate(content, jid, quoted) {
        const pollUpdate = content.pollUpdateMessage || content.pollUpdate
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { pollUpdateMessage: pollUpdate },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleOrderMessage(content, jid, quoted) {
        const orderData = content.orderMessage
        const orderContent = {
            orderMessage: {
                orderId: orderData.orderId || 'POUCODE' + Date.now(),
                thumbnail: orderData.thumbnail || null,
                itemCount: orderData.itemCount || 0,
                status: 'ACCEPTED',
                surface: 'CATALOG',
                message: orderData.message,
                orderTitle: orderData.orderTitle,
                sellerJid: '0@s.whatsapp.net',
                token: orderData.token || 'POUCODE_EXAMPLE_TOKEN',
                totalAmount1000: orderData.totalAmount1000 || 0,
                totalCurrencyCode: orderData.totalCurrencyCode || 'IDR',
                messageVersion: 2
            }
        }
        const msg = await this.utils.generateWAMessageFromContent(jid, orderContent, { quoted })
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleGroupStory(content, jid, quoted) {
        const storyData = content.groupStatus
        let messageContent
        if (storyData.message) {
            messageContent = storyData
        } else {
            if (typeof this.utils?.generateWAMessageContent === 'function') {
                messageContent = await this.utils.generateWAMessageContent(storyData, {
                    upload: this.waUploadToServer
                })
            } else {
                messageContent = await Utils.generateWAMessageContent(storyData, {
                    upload: this.waUploadToServer
                })
            }
        }
        const msg = {
            message: {
                groupStatusMessageV2: {
                    message: messageContent.message || messageContent
                }
            }
        }
        await this.relayMessage(jid, msg.message, {
            messageId: this.utils.generateMessageID()
        })
        return msg
    }

    async handleGbLabel(content, jid) {
        const x = content.groupLabel
        if (!jid.endsWith('@g.us')) {
            throw new Error('group required!')
        }
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            {
                protocolMessage: {
                    type: 'GROUP_MEMBER_LABEL_CHANGE',
                    memberLabel: {
                        label: x.labelText.slice(0, 30)
                    }
                }
            },
            {}
        )
        await this.relayMessage(jid, msg.message, {
            messageId: msg.key.id,
            additionalNodes: [
                {
                    tag: 'meta',
                    attrs: {
                        tag_reason: 'user_update',
                        appdata: 'member_tag'
                    },
                    content: undefined
                }
            ]
        })
        return msg
    }

    async handleInteractive(content, jid, quoted) {
        const interactive = content.interactive
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { interactiveMessage: interactive },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleButtons(content, jid, quoted) {
        const buttons = content.buttons
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { buttonsMessage: buttons },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleList(content, jid, quoted) {
        const list = content.list
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { listMessage: list },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleTemplate(content, jid, quoted) {
        const template = content.template
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { templateMessage: template },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleRich(content, jid, quoted) {
        const { buildRichMessageContent } = await import('../Utils/rich-message.js')
        const rich = buildRichMessageContent(content.rich)
        const messageId = this.utils.generateMessageID()
        await this.relayMessage(jid, rich, { messageId, quoted })
        return { message: rich, key: { id: messageId, remoteJid: jid, fromMe: true } }
    }

    async handleViewOnce(content, jid, quoted) {
        const viewOnce = content.viewOnce
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { viewOnceMessage: viewOnce },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleSticker(content, jid, quoted) {
        const sticker = content.sticker
        const msg = await this.utils.generateWAMessage(
            jid,
            { sticker },
            {
                quoted,
                upload: this.waUploadToServer
            }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleLocation(content, jid, quoted) {
        const location = content.location
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { locationMessage: location },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }

    async handleContact(content, jid, quoted) {
        const contact = content.contact
        const msg = await this.utils.generateWAMessageFromContent(
            jid,
            { contactMessage: contact },
            { quoted }
        )
        await this.relayMessage(jid, msg.message, { messageId: msg.key.id })
        return msg
    }
}
