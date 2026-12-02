
// src/Utils/rich-message-utils.ts

export function generateMarkdownContent(opts: {
  markdown: string
  title?: string
  footer?: string
}) {
  const { markdown, title, footer } = opts

  if (!markdown || typeof markdown !== 'string') {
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
// WHATSAPP MESSAGE WRAPPERS
// ========================================

const MESSAGE_WRAPPERS = [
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
// WHATSAPP MESSAGE TYPES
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

  // Contact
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

  // Product / Commerce
  'productMessage',
  'productListMessage',
  'orderMessage',
  'catalogMessage',
  'listResponseMessage',

  // Payment
  'requestPaymentMessage',
  'sendPaymentMessage',
  'declinePaymentRequestMessage',
  'cancelPaymentRequestMessage',
  'paymentInviteMessage',

  // Group / Community
  'groupInviteMessage',
  'groupMentionedMessage',
  'groupStatusMessage',

  // System
  'protocolMessage',
  'senderKeyDistributionMessage',
  'messageContextInfo',
  'deviceSentMessage',
  'encReactionMessage',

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
// EXTRACT MESSAGE CONTENT
// ========================================

export function extractIE(message: any, depth = 0): any {
  if (!message || typeof message !== 'object') {
    return null
  }

  // Prevent infinite recursion
  if (depth > 20) return null

  // Unwrap standard Baileys message
  if (message.message) {
    return extractIE(message.message, depth + 1)
  }

  // Unwrap WhatsApp wrappers
  for (const wrapper of MESSAGE_WRAPPERS) {
    const wrapped = message[wrapper]

    if (wrapped?.message) {
      const result = extractIE(
        wrapped.message,
        depth + 1
      )

      if (result) return result
    }
  }

  // Find known message types
  for (const type of MESSAGE_TYPES) {
    if (message[type]) {
      return {
        [type]: message[type]
      }
    }
  }

  // Handle unknown nested message types
  for (const [key, value] of Object.entries(message)) {
    if (
      value &&
      typeof value === 'object' &&
      !MESSAGE_WRAPPERS.includes(key)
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

export function getMessageType(message: any, depth = 0): string | null {
  if (!message || typeof message !== 'object') {
    return null
  }

  if (depth > 20) return null

  if (message.message) {
    return getMessageType(message.message, depth + 1)
  }

  for (const wrapper of MESSAGE_WRAPPERS) {
    if (message[wrapper]?.message) {
      return getMessageType(
        message[wrapper].message,
        depth + 1
      )
    }
  }

  for (const type of MESSAGE_TYPES) {
    if (message[type] !== undefined) {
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
  const content = extractIE(message)

  if (!content) return ''

  const type = getMessageType(message)

  if (type === 'conversation') {
    return typeof message.conversation === 'string'
      ? message.conversation
      : ''
  }

  const data = type ? content[type] : null

  if (!data) return ''

  return (
    data.text ||
    data.caption ||
    data.selectedDisplayText ||
    data.description ||
    data.title ||
    ''
  )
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

  return type && mediaTypes.includes(type)
    ? type
    : null
}

// ========================================
// CHECK MEDIA MESSAGE
// ========================================

export function isMediaMessage(message: any): boolean {
  return getMediaType(message) !== null
}

// ========================================
// GET MESSAGE CONTENT TYPE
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
      'stickerMessage'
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
    [
      'locationMessage',
      'liveLocationMessage'
    ].includes(type)
  ) return 'location'

  if (
    [
      'contactMessage',
      'contactsArrayMessage'
    ].includes(type)
  ) return 'contact'

  if (
    type.startsWith('poll')
  ) return 'poll'

  if (
    [
      'productMessage',
      'productListMessage',
      'orderMessage',
      'catalogMessage'
    ].includes(type)
  ) return 'commerce'

  if (
    [
      'requestPaymentMessage',
      'sendPaymentMessage',
      'declinePaymentRequestMessage',
      'cancelPaymentRequestMessage',
      'paymentInviteMessage'
    ].includes(type)
  ) return 'payment'

  if (
    [
      'reactionMessage',
      'encReactionMessage'
    ].includes(type)
  ) return 'reaction'

  return 'other'
}
