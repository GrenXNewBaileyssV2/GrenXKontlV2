
// src/Utils/rich-message-utils.ts

export type RichMessageOptions = {
  markdown: string
  title?: string
  footer?: string
}

export function generateMarkdownContent(opts: RichMessageOptions) {
  const { markdown, title, footer } = opts

  if (typeof markdown !== 'string' || !markdown.trim()) {
    throw new Error('markdown wajib berupa string non-empty')
  }

  return {
    __typename: 'GenAIMarkdownTextUXPrimitive',
    markdown,
    ...(title ? { title } : {}),
    ...(footer ? { footer } : {})
  }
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
]

// ========================================
// MESSAGE TYPES
// ========================================

export const MESSAGE_TYPES = [
  // Text
  'conversation',
  'extendedTextMessage',

  // Media
  'imageMessage',
  'videoMessage',
  'audioMessage',
  'documentMessage',
  'stickerMessage',

  // Interactive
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

  // Contacts
  'contactMessage',
  'contactsArrayMessage',

  // Location
  'locationMessage',
  'liveLocationMessage',

  // Poll
  'pollCreationMessage',
  'pollCreationMessageV2',
  'pollCreationMessageV3',
  'pollCreationMessageV4',
  'pollCreationMessageV5',
  'pollUpdateMessage',

  // Reaction
  'reactionMessage',
  'encReactionMessage',

  // Commerce
  'productMessage',
  'productListMessage',
  'orderMessage',
  'catalogMessage',

  // Payment
  'requestPaymentMessage',
  'sendPaymentMessage',
  'declinePaymentRequestMessage',
  'cancelPaymentRequestMessage',
  'paymentInviteMessage',

  // Group
  'groupInviteMessage',
  'groupStatusMessage',

  // System
  'protocolMessage',
  'senderKeyDistributionMessage',
  'deviceSentMessage',
  'messageContextInfo',

  // Other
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
]

// ========================================
// NORMALIZE MESSAGE
// ========================================

export function unwrapMessage(
  message: any,
  depth = 0
): any {
  if (!message || typeof message !== 'object') {
    return null
  }

  if (depth >= 20) return null

  // Baileys WAMessage
  if (message.message && typeof message.message === 'object') {
    return unwrapMessage(message.message, depth + 1)
  }

  // WhatsApp wrappers
  for (const wrapper of MESSAGE_WRAPPERS) {
    const wrapped = message[wrapper]

    if (wrapped?.message) {
      return unwrapMessage(wrapped.message, depth + 1)
    }

    // Edited message can have nested protocol content
    if (wrapped && typeof wrapped === 'object') {
      const result = unwrapMessage(wrapped, depth + 1)
      if (result) return result
    }
  }

  return message
}

// ========================================
// EXTRACT MESSAGE
// ========================================

export function extractIE(message: any, depth = 0): any {
  if (!message || typeof message !== 'object') {
    return null
  }

  if (depth >= 20) return null

  const content = unwrapMessage(message, depth)

  if (!content) return null

  // Standard message type
  for (const type of MESSAGE_TYPES) {
    if (
      Object.prototype.hasOwnProperty.call(content, type) &&
      content[type] != null
    ) {
      return {
        [type]: content[type]
      }
    }
  }

  // Fallback for unknown future message types.
  // Only inspect nested message-like objects.
  for (const [key, value] of Object.entries(content)) {
    if (
      key.toLowerCase().includes('message') &&
      value &&
      typeof value === 'object'
    ) {
      const result = extractIE(value, depth + 1)
      if (result) return result
    }
  }

  return null
}

// ========================================
// GET MESSAGE TYPE
// ========================================

export function getMessageType(
  message: any,
  depth = 0
): string | null {
  if (!message || typeof message !== 'object') {
    return null
  }

  if (depth >= 20) return null

  const content = unwrapMessage(message, depth)

  if (!content) return null

  for (const type of MESSAGE_TYPES) {
    if (
      Object.prototype.hasOwnProperty.call(content, type) &&
      content[type] != null
    ) {
      return type
    }
  }

  return null
}

// ========================================
// CHECK MESSAGE TYPE
// ========================================

export function isMessageType(
  message: any,
  type: string
): boolean {
  return getMessageType(message) === type
}

// ========================================
// GET MESSAGE TEXT
// ========================================

export function getMessageText(message: any): string {
  const content = unwrapMessage(message)

  if (!content) return ''

  if (typeof content.conversation === 'string') {
    return content.conversation
  }

  const type = getMessageType(content)

  if (!type) return ''

  const data = content[type]

  if (!data || typeof data !== 'object') {
    return ''
  }

  const candidates = [
    data.text,
    data.caption,
    data.selectedDisplayText,
    data.description,
    data.title,
    data.name
  ]

  return candidates.find(
    (value) => typeof value === 'string' && value.length > 0
  ) || ''
}

// ========================================
// GET MEDIA TYPE
// ========================================

export function getMediaType(message: any): string | null {
  const type = getMessageType(message)

  const mediaTypes = [
    'imageMessage',
    'videoMessage',
    'audioMessage',
    'documentMessage',
    'stickerMessage'
  ]

  return type && mediaTypes.includes(type) ? type : null
}

// ========================================
// CHECK MEDIA
// ========================================

export function isMediaMessage(message: any): boolean {
  return getMediaType(message) !== null
}

// ========================================
// MESSAGE CATEGORY
// ========================================

export function getMessageCategory(message: any): string {
  const type = getMessageType(message)

  if (!type) return 'unknown'

  if (
    ['conversation', 'extendedTextMessage'].includes(type)
  ) return 'text'

  if (
    [
      'imageMessage',
      'videoMessage',
      'audioMessage',
      'documentMessage',
      'stickerMessage',
      'albumMessage'
    ].includes(type)
  ) return 'media'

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
  ) return 'interactive'

  if (
    ['locationMessage', 'liveLocationMessage'].includes(type)
  ) return 'location'

  if (
    ['contactMessage', 'contactsArrayMessage'].includes(type)
  ) return 'contact'

  if (type.startsWith('poll')) return 'poll'

  if (
    [
      'productMessage',
      'productListMessage',
      'orderMessage',
      'catalogMessage'
    ].includes(type)
  ) return 'commerce'

  if (type.toLowerCase().includes('payment')) {
    return 'payment'
  }

  if (
    ['reactionMessage', 'encReactionMessage'].includes(type)
  ) return 'reaction'

  if (
    [
      'protocolMessage',
      'senderKeyDistributionMessage',
      'deviceSentMessage',
      'pinInChatMessage',
      'keepInChatMessage'
    ].includes(type)
  ) return 'system'

  return 'other'
}

// ========================================
// GET FULL MESSAGE CONTENT
// ========================================

export function getFullMessage(message: any): any {
  return unwrapMessage(message)
}

// ========================================
// GET MESSAGE CAPTION
// ========================================

export function getMessageCaption(message: any): string {
  const content = unwrapMessage(message)
  if (!content) return ''

  const type = getMessageType(content)
  if (!type) return ''

  const data = content[type]

  if (!data || typeof data !== 'object') return ''

  return typeof data.caption === 'string'
    ? data.caption
    : ''
}

// ========================================
// GET MESSAGE MIME TYPE
// ========================================

export function getMessageMimeType(message: any): string | null {
  const content = unwrapMessage(message)
  if (!content) return null

  const type = getMessageType(content)
  if (!type) return null

  const data = content[type]

  return typeof data?.mimetype === 'string'
    ? data.mimetype
    : null
}

// ========================================
// GET QUOTED MESSAGE
// ========================================

export function getQuotedMessage(message: any): any {
  const content = unwrapMessage(message)
  if (!content) return null

  const type = getMessageType(content)
  if (!type) return null

  const contextInfo = content[type]?.contextInfo

  return contextInfo?.quotedMessage || null
}
