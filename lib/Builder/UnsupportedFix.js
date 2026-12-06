import crypto from 'crypto';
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
    global.sock, global.client, global.Gren, global.conn,
  ];
  for (const g of globals) {
    if (g && typeof g.sendMessage === 'function') return g;
  }
  return null;
};

const injectViewOnceProto = () => {
  try {
    if (!proto.ViewOnceMessage) {
      const ViewOnceMessage = new protobuf.Type('ViewOnceMessage')
        .add(new protobuf.Field('message', 1, 'Message'));
      proto.add(ViewOnceMessage);
    }
    if (proto.Message?.fields && !proto.Message.fields.viewOnceMessage) {
      proto.Message.add(new protobuf.Field('viewOnceMessage', 37, 'ViewOnceMessage'));
    }
    if (!proto.ViewOnceMessageV2) {
      const ViewOnceMessageV2 = new protobuf.Type('ViewOnceMessageV2')
        .add(new protobuf.Field('message', 1, 'Message'));
      proto.add(ViewOnceMessageV2);
    }
    if (proto.Message?.fields && !proto.Message.fields.viewOnceMessageV2) {
      proto.Message.add(new protobuf.Field('viewOnceMessageV2', 41, 'ViewOnceMessageV2'));
    }
  } catch (e) {
    console.log('Inject ViewOnce Error:', e.message);
  }
};

injectViewOnceProto();

const generateId = () => crypto.randomBytes(16).toString('hex').toUpperCase();

const normalizeJid = (jid) => {
  if (!jid) return jid;
  if (jid.includes('@')) return jid;
  return `${jid.replace(/\D/g, '')}@s.whatsapp.net`;
};

const safeContextInfo = (ctx) => {
  if (!ctx) return {};
  return { mentionedJid: ctx.mentionedJid || [], ...ctx };
};

const buildInteractive = (body, footer, buttons, title) => {
  const interactive = proto.Message.InteractiveMessage.create({
    body: { text: body },
    footer: { text: footer },
    nativeFlowMessage: {
      buttons,
      messageParamsJson: '',
    },
  });
  if (title) interactive.header = { title, hasMediaAttachment: false };
  return interactive;
};

const relayInteractive = async (sock, jid, interactive, extra = {}) => {
  const content = extra.viewOnce
    ? {
        viewOnceMessage: {
          message: {
            messageContextInfo: { deviceListMetadataVersion: 2, deviceListMetadata: {} },
            interactiveMessage: interactive,
          },
        },
      }
    : { interactiveMessage: interactive };
  const msg = generateWAMessageFromContent(jid, content, {
    userJid: sock.user?.id || jid,
  });
  return sock.relayMessage(jid, msg.message, { messageId: msg.key.id });
};

export class AllTypeMessage {
  constructor(sock, jid) {
    this.sock = resolveSock(sock);
    this.jid = normalizeJid(jid);
    if (!this.sock) throw new Error('Socket tidak ditemukan');
  }

  static from(sock, jid) {
    return new AllTypeMessage(sock, jid);
  }

  async sendText(text, options = {}) {
    const { quoted = null, contextInfo = null, noSelfSync = false } = options;
    return this.sock.sendMessage(this.jid, { text }, {
      quoted,
      noSelfSync,
      ...(contextInfo ? { contextInfo: safeContextInfo(contextInfo) } : {}),
    });
  }

  async sendTextNoSelfSync(text, quoted = null) {
    return this.sock.sendMessage(this.jid, { text }, { quoted, noSelfSync: true });
  }

  async sendMention(text, mentions = [], quoted = null) {
    return this.sock.sendMessage(this.jid, {
      text,
      mentions: mentions.map(normalizeJid),
    }, { quoted });
  }

  async sendViewOnce(content, quoted = null) {
    return this.sock.sendMessage(this.jid, { ...content, viewOnce: true }, { quoted });
  }

  async sendViewOnceText(text, quoted = null) {
    return this.sendViewOnce({ text }, quoted);
  }

  async sendViewOnceImage(imageUrl, caption = '', quoted = null) {
    return this.sendViewOnce({ image: { url: imageUrl }, caption }, quoted);
  }

  async sendViewOnceVideo(videoUrl, caption = '', quoted = null) {
    return this.sendViewOnce({ video: { url: videoUrl }, caption }, quoted);
  }

  async sendViewOnceAudio(audioUrl, quoted = null) {
    return this.sendViewOnce({
      audio: { url: audioUrl },
      mimetype: 'audio/ogg; codecs=opus',
      ptt: true,
    }, quoted);
  }

  async sendViewOnceV2(content, quoted = null) {
    return this.sock.sendMessage(this.jid, { ...content, viewOnceV2: true }, { quoted });
  }

  async sendImage(imageUrl, caption = '', options = {}) {
    const { quoted = null, contextInfo = null, viewOnce = false } = options;
    return this.sock.sendMessage(this.jid, {
      image: { url: imageUrl },
      caption,
      ...(viewOnce ? { viewOnce: true } : {}),
    }, {
      quoted,
      ...(contextInfo ? { contextInfo: safeContextInfo(contextInfo) } : {}),
    });
  }

  async sendVideo(videoUrl, caption = '', options = {}) {
    const { quoted = null, contextInfo = null, viewOnce = false, gifPlayback = false } = options;
    return this.sock.sendMessage(this.jid, {
      video: { url: videoUrl },
      caption,
      gifPlayback,
      ...(viewOnce ? { viewOnce: true } : {}),
    }, {
      quoted,
      ...(contextInfo ? { contextInfo: safeContextInfo(contextInfo) } : {}),
    });
  }

  async sendDocument(docUrl, fileName = 'file.pdf', mimetype = 'application/pdf', options = {}) {
    const { quoted = null, caption = '', contextInfo = null } = options;
    return this.sock.sendMessage(this.jid, {
      document: { url: docUrl },
      fileName,
      mimetype,
      caption,
    }, {
      quoted,
      ...(contextInfo ? { contextInfo: safeContextInfo(contextInfo) } : {}),
    });
  }

  async sendGif(gifUrl, caption = '', quoted = null) {
    return this.sock.sendMessage(this.jid, {
      video: { url: gifUrl },
      caption,
      gifPlayback: true,
    }, { quoted });
  }

  async sendAudio(audioUrl, options = {}) {
    const { quoted = null, ptt = false, mimetype = 'audio/mp4' } = options;
    return this.sock.sendMessage(this.jid, {
      audio: { url: audioUrl },
      mimetype,
      ptt,
    }, { quoted });
  }

  async sendVoiceNote(audioUrl, quoted = null) {
    return this.sendAudio(audioUrl, { quoted, ptt: true, mimetype: 'audio/ogg; codecs=opus' });
  }

  async sendAudioMp3(audioUrl, quoted = null) {
    return this.sendAudio(audioUrl, { quoted, ptt: false, mimetype: 'audio/mpeg' });
  }

  async sendSticker(stickerUrl, quoted = null) {
    return this.sock.sendMessage(this.jid, { sticker: { url: stickerUrl } }, { quoted });
  }

  async sendStickerPacks(packData, quoted = null) {
    const payload = { stickerPacks: packData };
    return this.sock.sendMessage(this.jid, payload, { quoted });
  }

  async sendLocation(lat, lng, options = {}) {
    const { name = '', address = '', url = '', quoted = null } = options;
    return this.sock.sendMessage(this.jid, {
      location: { degreesLatitude: lat, degreesLongitude: lng, name, address, url },
    }, { quoted });
  }

  async sendLiveLocation(lat, lng, accuracy = 0, caption = '', quoted = null) {
    return this.sock.sendMessage(this.jid, {
      liveLocation: { degreesLatitude: lat, degreesLongitude: lng, accuracyInMeters: accuracy, caption },
    }, { quoted });
  }

  async sendContact(contacts, quoted = null) {
    const list = Array.isArray(contacts) ? contacts : [contacts];
    return this.sock.sendMessage(this.jid, {
      contacts: {
        displayName: list.length === 1 ? list[0].displayName : `${list.length} kontak`,
        contacts: list,
      },
    }, { quoted });
  }

  async sendPoll(name, options, selectableCount = 1, quoted = null) {
    return this.sock.sendMessage(this.jid, {
      poll: { name, values: options, selectableCount, toAnnouncementGroup: false },
    }, { quoted });
  }

  async sendQuiz(name, options, correctAnswer, quoted = null) {
    const values = options.map((o) => (o === correctAnswer ? `${o} (Benar)` : o));
    return this.sock.sendMessage(this.jid, {
      poll: { name, values, selectableCount: 1, toAnnouncementGroup: false },
    }, { quoted });
  }

  async sendPollResultSnapshot(pollResultMessage, quoted = null) {
    return this.sock.sendMessage(this.jid, { pollResultMessage }, { quoted });
  }

  async sendQuickReply(text, buttons, options = {}) {
    const { footer = '', quoted = null } = options;
    if (typeof this.sock.sendQuickReplyMessage === 'function') {
      return this.sock.sendQuickReplyMessage(this.jid, text, buttons, { footer, quoted });
    }
    const interactive = buildInteractive(text, footer, buttons.map((b) => ({
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({ display_text: b.displayText || b.text, id: b.id }),
    })));
    return relayInteractive(this.sock, this.jid, interactive);
  }

  async sendUrlButtons(text, buttons, options = {}) {
    const { footer = '', quoted = null } = options;
    if (typeof this.sock.sendUrlButtonsMessage === 'function') {
      return this.sock.sendUrlButtonsMessage(this.jid, text, buttons, { footer, quoted });
    }
    const interactive = buildInteractive(text, footer, buttons.map((b) => ({
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({ display_text: b.displayText, url: b.url }),
    })));
    return relayInteractive(this.sock, this.jid, interactive);
  }

  async sendListMessage(listData, quoted = null) {
    const { text = '', buttonText = 'Pilih', footer = '', title = '', sections = [] } = listData;
    if (typeof this.sock.sendListMessage === 'function') {
      return this.sock.sendListMessage(this.jid, { text, title, footer, buttonText, sections }, { quoted });
    }
    return this.sock.sendMessage(this.jid, { text, title, footer, buttonText, sections }, { quoted });
  }

  async sendCopyCode(text, code, displayText = 'Salin', options = {}) {
    const { footer = '', quoted = null } = options;
    if (typeof this.sock.sendCopyCodeMessage === 'function') {
      return this.sock.sendCopyCodeMessage(this.jid, text, code, displayText, { footer, quoted });
    }
    const interactive = buildInteractive(text, footer, [{
      name: 'cta_copy',
      buttonParamsJson: JSON.stringify({ display_text: displayText, copy_code: code }),
    }]);
    return relayInteractive(this.sock, this.jid, interactive);
  }

  async sendCallButton(text, phoneNumber, displayText = 'Telepon', options = {}) {
    const { footer = '', quoted = null } = options;
    if (typeof this.sock.sendCallButtonMessage === 'function') {
      return this.sock.sendCallButtonMessage(this.jid, text, phoneNumber, displayText, { footer, quoted });
    }
    const interactive = buildInteractive(text, footer, [{
      name: 'cta_call',
      buttonParamsJson: JSON.stringify({ display_text: displayText, phone_number: phoneNumber }),
    }]);
    return relayInteractive(this.sock, this.jid, interactive);
  }

  async sendCombinedButtons(text, buttons, options = {}) {
    const { footer = '', quoted = null } = options;
    if (typeof this.sock.sendCombinedButtonsMessage === 'function') {
      return this.sock.sendCombinedButtonsMessage(this.jid, text, buttons, { footer, quoted });
    }
    const mapped = buttons.map((b) => {
      if (b.type === 'reply') return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: b.displayText, id: b.id }) };
      if (b.type === 'url') return { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: b.displayText, url: b.url }) };
      if (b.type === 'call') return { name: 'cta_call', buttonParamsJson: JSON.stringify({ display_text: b.displayText, phone_number: b.phoneNumber }) };
      if (b.type === 'copy') return { name: 'cta_copy', buttonParamsJson: JSON.stringify({ display_text: b.displayText, copy_code: b.code }) };
      return b;
    });
    const interactive = buildInteractive(text, footer, mapped);
    return relayInteractive(this.sock, this.jid, interactive);
  }

  async sendCarousel(carouselData, options = {}) {
    const { footer = '', quoted = null } = options;
    if (typeof this.sock.sendCarouselMessage === 'function') {
      return this.sock.sendCarouselMessage(this.jid, carouselData, { footer, quoted });
    }
    return this.sock.sendMessage(this.jid, { text: carouselData.text || '', carousel: carouselData }, { quoted });
  }

  async sendInteractiveButtons(bodyText, buttons, options = {}) {
    const { footer = '', title = '', quoted = null } = options;
    const interactive = buildInteractive(bodyText, footer, buttons, title);
    return relayInteractive(this.sock, this.jid, interactive);
  }

  async sendNativeFlowMessage(bodyText, buttons, options = {}) {
    const { footer = '', title = '', viewOnce = false, quoted = null } = options;
    const interactive = buildInteractive(bodyText, footer, buttons, title);
    return relayInteractive(this.sock, this.jid, interactive, { viewOnce });
  }

  async sendButtonsMessage(bodyText, buttons, options = {}) {
    const { footer = '', title = '', quoted = null } = options;
    const interactive = buildInteractive(bodyText, footer, buttons, title);
    return relayInteractive(this.sock, this.jid, interactive);
  }

  async sendProduct(productData, options = {}) {
    const msg = generateWAMessageFromContent(this.jid, {
      productMessage: productData,
    }, { userJid: this.sock.user?.id || this.jid });
    return this.sock.relayMessage(this.jid, msg.message, { messageId: msg.key.id });
  }

  async sendOrderMessage(orderData, quoted = null) {
    const {
      thumbnail, message = '', orderTitle = '',
      totalAmount1000 = 0, totalCurrencyCode = 'IDR',
    } = orderData;
    return this.sock.sendMessage(this.jid, {
      thumbnail,
      message,
      orderTitle,
      totalAmount1000,
      totalCurrencyCode,
    }, { quoted });
  }

  async sendOrder(orderData, quoted = null) {
    return this.sendOrderMessage(orderData, quoted);
  }

  async sendPaymentRequest(fromJid, text = 'Mohon bayar', quoted = null) {
    return this.sock.sendMessage(this.jid, {
      text,
      requestPaymentFrom: normalizeJid(fromJid),
    }, { quoted });
  }

  async sendGroupLabel(labelText, quoted = null) {
    return this.sock.sendMessage(this.jid, { groupLabel: { labelText } }, { quoted });
  }

  async sendStatusMention(content) {
    return this.sock.statusMention(this.jid, content);
  }

  async sendMessageMembers(content, options = {}) {
    return this.sock.sendMessageMembers(this.jid, content, options);
  }

  async sendReaction(key, emoji) {
    return this.sock.sendMessage(this.jid, { react: { text: emoji, key } });
  }

  async relayMessage(message, options = {}) {
    return this.sock.relayMessage(this.jid, message, {
      messageId: generateId(),
      ...options,
    });
  }

  async relayRaw(rawMessage, options = {}) {
    return this.sock.relayMessage(this.jid, rawMessage, {
      messageId: generateId(),
      ...options,
    });
  }
}

export const sendText = (sock, jid, text, options) => new AllTypeMessage(sock, jid).sendText(text, options);
export const sendTextNoSelfSync = (sock, jid, text, quoted) => new AllTypeMessage(sock, jid).sendTextNoSelfSync(text, quoted);
export const sendMention = (sock, jid, text, mentions, quoted) => new AllTypeMessage(sock, jid).sendMention(text, mentions, quoted);
export const sendViewOnce = (sock, jid, content, quoted) => new AllTypeMessage(sock, jid).sendViewOnce(content, quoted);
export const sendViewOnceText = (sock, jid, text, quoted) => new AllTypeMessage(sock, jid).sendViewOnceText(text, quoted);
export const sendViewOnceImage = (sock, jid, imageUrl, caption, quoted) => new AllTypeMessage(sock, jid).sendViewOnceImage(imageUrl, caption, quoted);
export const sendViewOnceVideo = (sock, jid, videoUrl, caption, quoted) => new AllTypeMessage(sock, jid).sendViewOnceVideo(videoUrl, caption, quoted);
export const sendViewOnceAudio = (sock, jid, audioUrl, quoted) => new AllTypeMessage(sock, jid).sendViewOnceAudio(audioUrl, quoted);
export const sendViewOnceV2 = (sock, jid, content, quoted) => new AllTypeMessage(sock, jid).sendViewOnceV2(content, quoted);
export const sendImage = (sock, jid, imageUrl, caption, options) => new AllTypeMessage(sock, jid).sendImage(imageUrl, caption, options);
export const sendVideo = (sock, jid, videoUrl, caption, options) => new AllTypeMessage(sock, jid).sendVideo(videoUrl, caption, options);
export const sendDocument = (sock, jid, docUrl, fileName, mimetype, options) => new AllTypeMessage(sock, jid).sendDocument(docUrl, fileName, mimetype, options);
export const sendGif = (sock, jid, gifUrl, caption, quoted) => new AllTypeMessage(sock, jid).sendGif(gifUrl, caption, quoted);
export const sendAudio = (sock, jid, audioUrl, options) => new AllTypeMessage(sock, jid).sendAudio(audioUrl, options);
export const sendVoiceNote = (sock, jid, audioUrl, quoted) => new AllTypeMessage(sock, jid).sendVoiceNote(audioUrl, quoted);
export const sendAudioMp3 = (sock, jid, audioUrl, quoted) => new AllTypeMessage(sock, jid).sendAudioMp3(audioUrl, quoted);
export const sendSticker = (sock, jid, stickerUrl, quoted) => new AllTypeMessage(sock, jid).sendSticker(stickerUrl, quoted);
export const sendStickerPacks = (sock, jid, packData, quoted) => new AllTypeMessage(sock, jid).sendStickerPacks(packData, quoted);
export const sendLocation = (sock, jid, lat, lng, options) => new AllTypeMessage(sock, jid).sendLocation(lat, lng, options);
export const sendLiveLocation = (sock, jid, lat, lng, accuracy, caption, quoted) => new AllTypeMessage(sock, jid).sendLiveLocation(lat, lng, accuracy, caption, quoted);
export const sendContact = (sock, jid, contacts, quoted) => new AllTypeMessage(sock, jid).sendContact(contacts, quoted);
export const sendPoll = (sock, jid, name, options, selectableCount, quoted) => new AllTypeMessage(sock, jid).sendPoll(name, options, selectableCount, quoted);
export const sendQuiz = (sock, jid, name, options, correctAnswer, quoted) => new AllTypeMessage(sock, jid).sendQuiz(name, options, correctAnswer, quoted);
export const sendPollResultSnapshot = (sock, jid, pollResultMessage, quoted) => new AllTypeMessage(sock, jid).sendPollResultSnapshot(pollResultMessage, quoted);
export const sendQuickReply = (sock, jid, text, buttons, options) => new AllTypeMessage(sock, jid).sendQuickReply(text, buttons, options);
export const sendUrlButtons = (sock, jid, text, buttons, options) => new AllTypeMessage(sock, jid).sendUrlButtons(text, buttons, options);
export const sendListMessage = (sock, jid, listData, quoted) => new AllTypeMessage(sock, jid).sendListMessage(listData, quoted);
export const sendCopyCode = (sock, jid, text, code, displayText, options) => new AllTypeMessage(sock, jid).sendCopyCode(text, code, displayText, options);
export const sendCallButton = (sock, jid, text, phoneNumber, displayText, options) => new AllTypeMessage(sock, jid).sendCallButton(text, phoneNumber, displayText, options);
export const sendCombinedButtons = (sock, jid, text, buttons, options) => new AllTypeMessage(sock, jid).sendCombinedButtons(text, buttons, options);
export const sendCarousel = (sock, jid, carouselData, options) => new AllTypeMessage(sock, jid).sendCarousel(carouselData, options);
export const sendInteractiveButtons = (sock, jid, bodyText, buttons, options) => new AllTypeMessage(sock, jid).sendInteractiveButtons(bodyText, buttons, options);
export const sendNativeFlowMessage = (sock, jid, bodyText, buttons, options) => new AllTypeMessage(sock, jid).sendNativeFlowMessage(bodyText, buttons, options);
export const sendButtonsMessage = (sock, jid, bodyText, buttons, options) => new AllTypeMessage(sock, jid).sendButtonsMessage(bodyText, buttons, options);
export const sendProduct = (sock, jid, productData, options) => new AllTypeMessage(sock, jid).sendProduct(productData, options);
export const sendOrderMessage = (sock, jid, orderData, quoted) => new AllTypeMessage(sock, jid).sendOrderMessage(orderData, quoted);
export const sendOrder = (sock, jid, orderData, quoted) => new AllTypeMessage(sock, jid).sendOrder(orderData, quoted);
export const sendPaymentRequest = (sock, jid, fromJid, text, quoted) => new AllTypeMessage(sock, jid).sendPaymentRequest(fromJid, text, quoted);
export const sendGroupLabel = (sock, jid, labelText, quoted) => new AllTypeMessage(sock, jid).sendGroupLabel(labelText, quoted);
export const sendStatusMention = (sock, jid, content) => new AllTypeMessage(sock, jid).sendStatusMention(content);
export const sendMessageMembers = (sock, jid, content, options) => new AllTypeMessage(sock, jid).sendMessageMembers(content, options);
export const sendReaction = (sock, jid, key, emoji) => new AllTypeMessage(sock, jid).sendReaction(key, emoji);
export const relayMessage = (sock, jid, message, options) => new AllTypeMessage(sock, jid).relayMessage(message, options);
export const relayRaw = (sock, jid, rawMessage, options) => new AllTypeMessage(sock, jid).relayRaw(rawMessage, options);
export { generateId, normalizeJid, safeContextInfo, resolveSock };
export default AllTypeMessage;
