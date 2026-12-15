import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;
const M = proto?.Message || {};

const safeLookup = function (name) {
  return (this && this[name]) || (proto && proto[name]) || null;
};

if (proto && typeof proto.lookupTypeOrEnum !== 'function') {
  proto.lookupTypeOrEnum = safeLookup;
}

export const Schema = {
  Message: M,

  ExtendedTextMessage: M.ExtendedTextMessage,
  ExtendedTextFontType: M.ExtendedTextMessage?.FontType,
  ExtendedTextPreviewType: M.ExtendedTextMessage?.PreviewType,
  ExtendedTextInviteLinkGroupType: M.ExtendedTextMessage?.InviteLinkGroupType,

  ImageMessage: M.ImageMessage,
  ImageSourceType: M.ImageMessage?.ImageSourceType,
  VideoMessage: M.VideoMessage,
  VideoAttribution: M.VideoMessage?.Attribution,
  VideoSourceType: M.VideoMessage?.VideoSourceType,
  AudioMessage: M.AudioMessage,
  DocumentMessage: M.DocumentMessage,
  StickerMessage: M.StickerMessage,
  StickerPackMessage: M.StickerPackMessage,
  AlbumMessage: M.AlbumMessage,

  LocationMessage: M.LocationMessage,
  LiveLocationMessage: M.LiveLocationMessage,

  ContactMessage: M.ContactMessage,
  ContactsArrayMessage: M.ContactsArrayMessage,

  InteractiveMessage: M.InteractiveMessage,
  InteractiveMessageBody: M.InteractiveMessage?.Body,
  InteractiveMessageFooter: M.InteractiveMessage?.Footer,
  InteractiveMessageHeader: M.InteractiveMessage?.Header,
  InteractiveMessageBloksWidget: M.InteractiveMessage?.BloksWidget,
  InteractiveMessageNativeFlowMessage: M.InteractiveMessage?.NativeFlowMessage,
  InteractiveMessageNativeFlowButton: M.InteractiveMessage?.NativeFlowMessage?.NativeFlowButton,
  InteractiveMessageCarouselMessage: M.InteractiveMessage?.CarouselMessage,
  InteractiveMessageCarouselCardType: M.InteractiveMessage?.CarouselMessage?.CarouselCardType,
  InteractiveMessageShopMessage: M.InteractiveMessage?.ShopMessage,
  InteractiveMessageCollectionMessage: M.InteractiveMessage?.CollectionMessage,
  InteractiveMessageShopSurface: M.InteractiveMessage?.ShopMessage?.Surface,

  ButtonsMessage: M.ButtonsMessage,
  ButtonsMessageButton: M.ButtonsMessage?.Button,
  ButtonsMessageButtonButtonText: M.ButtonsMessage?.Button?.ButtonText,
  ButtonsMessageButtonNativeFlowInfo: M.ButtonsMessage?.Button?.NativeFlowInfo,
  ButtonsMessageButtonType: M.ButtonsMessage?.Button?.Type,
  ButtonsMessageHeaderType: M.ButtonsMessage?.HeaderType,
  ButtonsResponseMessage: M.ButtonsResponseMessage,

  InteractiveResponseMessage: M.InteractiveResponseMessage,
  InteractiveResponseMessageBody: M.InteractiveResponseMessage?.Body,
  InteractiveResponseMessageNativeFlowResponseMessage: M.InteractiveResponseMessage?.NativeFlowResponseMessage,

  ListMessage: M.ListMessage,
  ListMessageSection: M.ListMessage?.Section,
  ListMessageRow: M.ListMessage?.Row,
  ListMessageListType: M.ListMessage?.ListType,
  ListResponseMessage: M.ListResponseMessage,

  TemplateMessage: M.TemplateMessage,
  TemplateMessageHydratedFourRowTemplate: M.TemplateMessage?.HydratedFourRowTemplate,
  TemplateMessageFourRowTemplate: M.TemplateMessage?.FourRowTemplate,

  PollCreationMessage: M.PollCreationMessage,
  PollCreationMessageOption: M.PollCreationMessage?.Option,
  PollContentType: proto.PollContentType || M.PollContentType || M.PollCreationMessage?.PollContentType || M.PollCreationMessage?.PollContentType,
  PollType: proto.PollType || M.PollType || M.PollCreationMessage?.PollType,
  PollUpdateMessage: M.PollUpdateMessage,
  PollResultSnapshotMessage: M.PollResultSnapshotMessage,

  richResponseMessage: M.richResponseMessage || proto.AIRichResponseMessage,
  AIRichResponseMessage: proto.AIRichResponseMessage || M.AIRichResponseMessage || M.richResponseMessage,
  AIRichResponseMessageType: proto.AIRichResponseMessageType,
  AIRichResponseSubMessage: proto.AIRichResponseSubMessage,
  AIRichResponseSubMessageType: proto.AIRichResponseSubMessageType,
  AIRichResponseGridImageMetadata: proto.AIRichResponseGridImageMetadata,
  AIRichResponseImageURL: proto.AIRichResponseImageURL,
  AIRichResponseInlineImageMetadata: proto.AIRichResponseInlineImageMetadata,
  AIRichResponseCodeMetadata: proto.AIRichResponseCodeMetadata,
  AIRichResponseCodeBlock: proto.AIRichResponseCodeMetadata?.AIRichResponseCodeBlock,
  AIRichResponseTableMetadata: proto.AIRichResponseTableMetadata,
  AIRichResponseTableRow: proto.AIRichResponseTableMetadata?.AIRichResponseTableRow,
  AIRichResponseDynamicMetadata: proto.AIRichResponseDynamicMetadata,
  AIRichResponseLatexMetadata: proto.AIRichResponseLatexMetadata,
  AIRichResponseLatexExpression: proto.AIRichResponseLatexMetadata?.AIRichResponseLatexExpression,
  AIRichResponseMapMetadata: proto.AIRichResponseMapMetadata,
  AIRichResponseMapAnnotation: proto.AIRichResponseMapMetadata?.AIRichResponseMapAnnotation,
  AIRichResponseContentItemsMetadata: proto.AIRichResponseContentItemsMetadata,
  AIRichResponseReelItem: proto.AIRichResponseContentItemsMetadata?.AIRichResponseReelItem,
  AIRichResponseContentType: proto.AIRichResponseContentItemsMetadata?.ContentType,
  AIRichResponseUnifiedResponse: proto.AIRichResponseUnifiedResponse,

  ContextInfo: proto.ContextInfo,
  ContextInfoAdReplyInfo: proto.ContextInfo?.AdReplyInfo,
  ContextInfoExternalAdReplyInfo: proto.ContextInfo?.ExternalAdReplyInfo,
  ContextInfoForwardedNewsletterMessageInfo: proto.ContextInfo?.ForwardedNewsletterMessageInfo,
  ContextInfoGroupMention: proto.GroupMention,
  ContextInfoStatusAttributionType: proto.ContextInfo?.StatusAttributionType,
  ContextInfoStatusSourceType: proto.ContextInfo?.StatusSourceType,
  ContextInfoPairedMediaType: proto.ContextInfo?.PairedMediaType,
  ContextInfoQuotedType: proto.ContextInfo?.QuotedType,

  ProtocolMessage: M.ProtocolMessage,
  ProtocolMessageType: M.ProtocolMessage?.Type,
  ProtocolMessageChatThemeSetting: M.ChatThemeSetting,
  ProtocolMessageChatDefaultWallpaper: M.ChatDefaultWallpaper,
  ProtocolMessageChatSolidColorWallpaper: M.ChatSolidColorWallpaper,
  ProtocolMessageChatStockImageWallpaper: M.ChatStockImageWallpaper,
  ProtocolMessageChatCustomImageWallpaper: M.ChatCustomImageWallpaper,
  ProtocolMessageChatAnimatedWallpaper: M.ChatAnimatedWallpaper || M.ChatThemeSetting?.ChatAnimatedWallpaper,
  FutureProofMessage: M.FutureProofMessage,
  GroupStatusMessageV2: M.groupStatusMessageV2 || M.FutureProofMessage,
  GroupStatusMessage: M.groupStatusMessage || M.FutureProofMessage,
  GroupStatusMentionMessage: M.groupStatusMentionMessage || M.FutureProofMessage,
  GroupMentionedMessage: M.groupMentionedMessage || M.FutureProofMessage,
  StatusMentionMessage: M.statusMentionMessage || M.FutureProofMessage,

  ChatLockSettings: proto.ChatLockSettings,
  GlobalSettings: proto.GlobalSettings,
  Conversation: proto.Conversation,
  DeviceCapabilities: proto.DeviceCapabilities,
  DeviceProps: proto.DeviceProps,
  DisappearingMode: proto.DisappearingMode,
  EphemeralSetting: proto.EphemeralSetting,
  LimitSharing: proto.LimitSharing,
  ACP2Setting: proto.ACP2Setting || null,
  GroupRootKey: proto.GroupRootKey || null,

  BotMetadata: proto.BotMetadata,
  BotCapabilityMetadata: proto.BotCapabilityMetadata,
  BotCapabilityType: proto.BotCapabilityMetadata?.BotCapabilityType,
  BotPromptSuggestions: proto.BotPromptSuggestions,
  BotPromptSuggestion: proto.BotPromptSuggestion,
  BotSuggestedPromptMetadata: proto.BotSuggestedPromptMetadata,
  BotMediaMetadata: proto.BotMediaMetadata,
  BotMemoryMetadata: proto.BotMemoryMetadata,
  BotMemoryFact: proto.BotMemoryFact,
  BotImagineMetadata: proto.BotImagineMetadata,
  BotImagineMetadataImagineType: proto.BotImagineMetadata?.ImagineType,
  BotModelMetadata: proto.BotModelMetadata,
  BotProgressIndicatorMetadata: proto.BotProgressIndicatorMetadata,
  BotPluginMetadata: proto.BotPluginMetadata,
  BotSourcesMetadata: proto.BotSourcesMetadata,
  BotFeedbackMessage: proto.BotFeedbackMessage,
  BotFeedbackKind: proto.BotFeedbackMessage?.BotFeedbackKind,

  GroupInviteMessage: M.GroupInviteMessage,
  GroupParticipant: proto.GroupParticipant,
  GroupParticipantRank: proto.GroupParticipant?.Rank,
  GroupRootKeyShare: proto.GroupRootKeyShare,
  NewsletterAdminInviteMessage: M.NewsletterAdminInviteMessage,
  NewsletterFollowerInviteMessage: M.NewsletterFollowerInviteMessage,
  InlineContact: proto.InlineContact,
  MemberLabel: proto.MemberLabel,

  ReactionMessage: M.ReactionMessage,
  EncReactionMessage: M.EncReactionMessage,
  EventMessage: M.EventMessage,
  EventInviteMessage: M.EventInviteMessage,
  EventResponseMessage: M.EventResponseMessage,
  EventResponseType: M.EventResponseMessage?.EventResponseType,
  PaymentInviteMessage: M.PaymentInviteMessage,
  PaymentInviteServiceType: M.PaymentInviteMessage?.ServiceType,
  PaymentDetailsMessage: M.paymentDetailsMessage || null,
  PaymentReminderMessage: M.PaymentReminderMessage,
  OrderMessage: M.OrderMessage,
  InvoiceMessage: M.InvoiceMessage,
  ProductMessage: M.ProductMessage,
  SendPaymentMessage: M.SendPaymentMessage,
  RequestPaymentMessage: M.RequestPaymentMessage,

  Call: M.Call,
  CallLogMessage: M.CallLogMessage,
  BCallMessage: M.BCallMessage,
  ScheduledCallCreationMessage: M.ScheduledCallCreationMessage,
  ScheduledCallEditMessage: M.ScheduledCallEditMessage,
  RequestLocationMessage: M.requestLocationMessage || null,
  RequestLocationUpdateMessage: M.requestLocationUpdateMessage || null,

  ReactionMessageKey: proto.MessageKey,
  MessageContextInfo: proto.MessageContextInfo,
  MessageAssociation: proto.MessageAssociation,
  MessageAssociationAssociationType: proto.MessageAssociation?.AssociationType,
  MessageHistoryBundle: M.MessageHistoryBundle,
  MessageHistoryNotice: M.MessageHistoryNotice,
  CommentMessage: M.CommentMessage,
  PinInChatMessage: M.PinInChatMessage,
  KeepInChatMessage: M.KeepInChatMessage,
  MusicMessage: M.musicMessage || null,
  EmbeddedMusic: proto.EmbeddedMusic,
  EmbeddedMessage: proto.EmbeddedMessage,
  EmbeddedContent: proto.EmbeddedContent,
  PlaceholderMessage: M.PlaceholderMessage,
  SecretEncryptedMessage: M.SecretEncryptedMessage,
  ConditionalRevealMessage: M.ConditionalRevealMessage,
  StatusNotificationMessage: M.StatusNotificationMessage,
  StatusQuestionAnswerMessage: M.StatusQuestionAnswerMessage,
  StatusQuotedMessage: M.StatusQuotedMessage,
  StatusStickerInteractionMessage: M.StatusStickerInteractionMessage,
  StatusLinkPreviewMetadata: M.statusLinkPreviewMetadata || null,

  CollectionName: proto.CollectionName,
  KeepType: proto.KeepType,
  MediaVisibility: proto.MediaVisibility,
  MediaKeyDomain: proto.MediaKeyDomain,
  PrivacySystemMessage: proto.PrivacySystemMessage,
  MutationProps: proto.MutationProps,
  KeepInChat: proto.KeepInChat,
  MediaRetryNotification: proto.MediaRetryNotification,
  MediaRetryNotificationResultType: proto.MediaRetryNotification?.ResultType
};

Schema.lookupTypeOrEnum = safeLookup;
Schema.proto = proto;

export const lookup = (name) => Schema[name] || proto?.[name] || null;

export const hasField = (messageName, fieldName) => {
  const m = Schema[messageName] || proto?.[messageName];
  return !!(m && m.fields && m.fields[fieldName]);
};

if (typeof globalThis !== 'undefined') {
  globalThis.Schema = Schema;
  globalThis.GrenSchema = Schema;
  globalThis.GrenLookup = lookup;
  globalThis.GrenHasField = hasField;
  globalThis.proto = globalThis.proto || proto;
  if (globalThis.proto && typeof globalThis.proto.lookupTypeOrEnum !== 'function') {
    globalThis.proto.lookupTypeOrEnum = safeLookup;
  }
}

export default Schema;
