// src/Utils/rich-message-utils.js
// JavaScript ES Module

// ========================================
// RICH MESSAGE MARKDOWN
// ========================================

export function generateMarkdownContent(opts) {
  const { markdown, title, footer } = opts || {};

  if (typeof markdown !== 'string' || !markdown.trim()) {
    throw new Error('markdown wajib berupa string non-empty');
  }

  return {
    __typename: 'GenAIMarkdownTextUXPrimitive',
    markdown,
    ...(title ? { title } : {}),
    ...(footer ? { footer } : {})
  };
}

// ========================================
// MESSAGE WRAPPERS
// ========================================

export const MESSAGE_WRAPPERS = [
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage',
  'editedMessage',
  'associatedChildMessage',
  'groupMentionedMessage'
];

// ========================================
// MESSAGE TYPES
// ========================================

export const MESSAGE_TYPES = [
  'conversation',
  'extendedTextMessage',

  'imageMessage',
  'videoMessage',
  'audioMessage',
  'documentMessage',
  'stickerMessage',

  'interactiveMessage',
  'interactiveResponseMessage',
  'nativeFlowResponseMessage',
  'buttonsMessage',
  'buttonsResponseMessage',
  'listMessage',
  'listResponseMessage',
  'templateMessage',
  'templateButtonReplyMessage',
  'highlyStructuredMessage',
  'carouselMessage',

  'contactMessage',
  'contactsArrayMessage',

  'locationMessage',
  'liveLocationMessage',

  'pollCreationMessage',
  'pollCreationMessageV2',
  'pollCreationMessageV3',
  'pollCreationMessageV4',
  'pollCreationMessageV5',
  'pollUpdateMessage',

  'reactionMessage',
  'encReactionMessage',

  'productMessage',
  'productListMessage',
  'orderMessage',
  'catalogMessage',

  'requestPaymentMessage',
  'sendPaymentMessage',
  'declinePaymentRequestMessage',
  'cancelPaymentRequestMessage',
  'paymentInviteMessage',

  'groupInviteMessage',
  'groupStatusMessage',

  'protocolMessage',
  'senderKeyDistributionMessage',
  'deviceSentMessage',
  'messageContextInfo',

  'call',
  'eventMessage',
  'pinInChatMessage',
  'keepInChatMessage',
  'scheduledCallCreationMessage',
  'scheduledCallEditMessage',
  'albumMessage',
  'statusMentionMessage',
  'limitSharingMessage',
  'botInvokeMessage',
  'aiQueryMessage',
  'aiResponseMessage'
];

// ========================================
// NORMALIZE MESSAGE
// ========================================

export function unwrapMessage(message, depth = 0) {
  if (!message || typeof message !== 'object') {
    return null;
  }

  if (depth >= 20) return null;

  if (message.message && typeof message.message === 'object') {
    return unwrapMessage(message.message, depth + 1);
  }

  for (const wrapper of MESSAGE_WRAPPERS) {
    const wrapped = message[wrapper];

    if (wrapped?.message) {
      return unwrapMessage(wrapped.message, depth + 1);
    }

    if (wrapped && typeof wrapped === 'object') {
      const result = unwrapMessage(wrapped, depth + 1);
      if (result) return result;
    }
  }

  return message;
}

// ========================================
// EXTRACT MESSAGE
// ========================================

export function extractIE(message, depth = 0) {
  if (!message || typeof message !== 'object') {
    return null;
  }

  if (depth >= 20) return null;

  const content = unwrapMessage(message, depth);

  if (!content) return null;

  for (const type of MESSAGE_TYPES) {
    if (
      Object.prototype.hasOwnProperty.call(content, type) &&
      content[type] != null
    ) {
      return {
        [type]: content[type]
      };
    }
  }

  for (const [key, value] of Object.entries(content)) {
    if (
      key.toLowerCase().includes('message') &&
      value &&
      typeof value === 'object'
    ) {
      const result = extractIE(value, depth + 1);
      if (result) return result;
    }
  }

  return null;
}

// ========================================
// GET MESSAGE TYPE
// ========================================

export function getMessageType(message, depth = 0) {
  if (!message || typeof message !== 'object') {
    return null;
  }

  if (depth >= 20) return null;

  const content = unwrapMessage(message, depth);

  if (!content) return null;

  for (const type of MESSAGE_TYPES) {
    if (
      Object.prototype.hasOwnProperty.call(content, type) &&
      content[type] != null
    ) {
      return type;
    }
  }

  return null;
}

// ========================================
// CHECK MESSAGE TYPE
// ========================================

export function isMessageType(message, type) {
  return getMessageType(message) === type;
}

// ========================================
// GET MESSAGE TEXT
// ========================================

export function getMessageText(message) {
  if (!message || typeof message !== 'object') {
    return '';
  }

  // Dukungan untuk format submessage sederhana { messageText: '...' }
  if (typeof message.messageText === 'string') {
    return message.messageText;
  }

  const content = unwrapMessage(message);

  if (!content) return '';

  if (typeof content.conversation === 'string') {
    return content.conversation;
  }

  const type = getMessageType(content);

  if (!type) return '';

  const data = content[type];

  if (!data || typeof data !== 'object') {
    return '';
  }

  const candidates = [
    data.text,
    data.caption,
    data.selectedDisplayText,
    data.description,
    data.title,
    data.name
  ];

  return candidates.find(
    value => typeof value === 'string' && value.length > 0
  ) || '';
}

// ========================================
// GET MEDIA TYPE
// ========================================

export function getMediaType(message) {
  const type = getMessageType(message);

  const mediaTypes = [
    'imageMessage',
    'videoMessage',
    'audioMessage',
    'documentMessage',
    'stickerMessage'
  ];

  return type && mediaTypes.includes(type) ? type : null;
}

// ========================================
// CHECK MEDIA
// ========================================

export function isMediaMessage(message) {
  return getMediaType(message) !== null;
}

// ========================================
// MESSAGE CATEGORY
// ========================================

export function getMessageCategory(message) {
  const type = getMessageType(message);

  if (!type) return 'unknown';

  if (
    ['conversation', 'extendedTextMessage'].includes(type)
  ) {
    return 'text';
  }

  if (
    [
      'imageMessage',
      'videoMessage',
      'audioMessage',
      'documentMessage',
      'stickerMessage',
      'albumMessage'
    ].includes(type)
  ) {
    return 'media';
  }

  if (
    [
      'interactiveMessage',
      'interactiveResponseMessage',
      'nativeFlowResponseMessage',
      'buttonsMessage',
      'buttonsResponseMessage',
      'listMessage',
      'listResponseMessage',
      'templateMessage',
      'templateButtonReplyMessage',
      'carouselMessage'
    ].includes(type)
  ) {
    return 'interactive';
  }

  if (
    ['locationMessage', 'liveLocationMessage'].includes(type)
  ) {
    return 'location';
  }

  if (
    ['contactMessage', 'contactsArrayMessage'].includes(type)
  ) {
    return 'contact';
  }

  if (type.startsWith('poll')) return 'poll';

  if (
    [
      'productMessage',
      'productListMessage',
      'orderMessage',
      'catalogMessage'
    ].includes(type)
  ) {
    return 'commerce';
  }

  if (type.toLowerCase().includes('payment')) {
    return 'payment';
  }

  if (
    ['reactionMessage', 'encReactionMessage'].includes(type)
  ) {
    return 'reaction';
  }

  if (
    [
      'protocolMessage',
      'senderKeyDistributionMessage',
      'deviceSentMessage',
      'pinInChatMessage',
      'keepInChatMessage'
    ].includes(type)
  ) {
    return 'system';
  }

  return 'other';
}

// ========================================
// GET FULL MESSAGE CONTENT
// ========================================

export function getFullMessage(message) {
  return unwrapMessage(message);
}

// ========================================
// GET MESSAGE CAPTION
// ========================================

export function getMessageCaption(message) {
  const content = unwrapMessage(message);

  if (!content) return '';

  const type = getMessageType(content);

  if (!type) return '';

  const data = content[type];

  if (!data || typeof data !== 'object') {
    return '';
  }

  return typeof data.caption === 'string'
    ? data.caption
    : '';
}

// ========================================
// GET MESSAGE MIME TYPE
// ========================================

export function getMessageMimeType(message) {
  const content = unwrapMessage(message);

  if (!content) return null;

  const type = getMessageType(content);

  if (!type) return null;

  const data = content[type];

  return typeof data?.mimetype === 'string'
    ? data.mimetype
    : null;
}

// ========================================
// GET QUOTED MESSAGE
// ========================================

export function getQuotedMessage(message) {
  const content = unwrapMessage(message);

  if (!content) return null;

  const type = getMessageType(content);

  if (!type) return null;

  const contextInfo = content[type]?.contextInfo;

  return contextInfo?.quotedMessage || null;
}
