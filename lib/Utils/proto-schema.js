import * as WAProto from '../../WAProto/index.js';

const proto = WAProto.proto || WAProto.default || WAProto;

if (proto && typeof proto.lookupTypeOrEnum !== 'function') {
  proto.lookupTypeOrEnum = function (name) {
    return this[name] || null;
  };
}

export const Schema = {
  // ===== Message (induk) =====
  Message: proto.Message,

  // ===== Konten teks =====
  ExtendedTextMessage: proto.Message?.ExtendedTextMessage,
  ExtendedTextFontType: proto.Message?.ExtendedTextMessage?.FontType,
  ExtendedTextPreviewType: proto.Message?.ExtendedTextMessage?.PreviewType,
  ExtendedTextInviteLinkGroupType: proto.Message?.ExtendedTextMessage?.InviteLinkGroupType,

  // ===== Media =====
  ImageMessage: proto.Message?.ImageMessage,
  ImageSourceType: proto.Message?.ImageMessage?.ImageSourceType,
  VideoMessage: proto.Message?.VideoMessage,
  VideoAttribution: proto.Message?.VideoMessage?.Attribution,
  VideoSourceType: proto.Message?.VideoMessage?.VideoSourceType,
  AudioMessage: proto.Message?.AudioMessage,
  DocumentMessage: proto.Message?.DocumentMessage,
  StickerMessage: proto.Message?.StickerMessage,
  StickerPackMessage: proto.Message?.StickerPackMessage,
  AlbumMessage: proto.Message?.AlbumMessage,

  // ===== Lokasi =====
  LocationMessage: proto.Message?.LocationMessage,
  LiveLocationMessage: proto.Message?.LiveLocationMessage,

  // ===== Kontak =====
  ContactMessage: proto.Message?.ContactMessage,
  ContactsArrayMessage: proto.Message?.ContactsArrayMessage,

  // ===== Interaktif / Tombol / Widget =====
  InteractiveMessage: proto.Message?.InteractiveMessage,
  InteractiveMessageBody: proto.Message?.InteractiveMessage?.Body,
  InteractiveMessageFooter: proto.Message?.InteractiveMessage?.Footer,
  InteractiveMessageHeader: proto.Message?.InteractiveMessage?.Header,
  InteractiveMessageBloksWidget: proto.Message?.InteractiveMessage?.BloksWidget,
  InteractiveMessageNativeFlowMessage: proto.Message?.InteractiveMessage?.NativeFlowMessage,
  InteractiveMessageNativeFlowButton: proto.Message?.InteractiveMessage?.NativeFlowMessage?.NativeFlowButton,
  InteractiveMessageCarouselMessage: proto.Message?.InteractiveMessage?.CarouselMessage,
  InteractiveMessageCarouselCardType: proto.Message?.InteractiveMessage?.CarouselMessage?.CarouselCardType,
  InteractiveMessageShopMessage: proto.Message?.InteractiveMessage?.ShopMessage,
  InteractiveMessageCollectionMessage: proto.Message?.InteractiveMessage?.CollectionMessage,
  InteractiveMessageShopSurface: proto.Message?.InteractiveMessage?.ShopMessage?.Surface,

  ButtonsMessage: proto.Message?.ButtonsMessage,
  ButtonsMessageButton: proto.Message?.ButtonsMessage?.Button,
  ButtonsMessageButtonButtonText: proto.Message?.ButtonsMessage?.Button?.ButtonText,
  ButtonsMessageButtonNativeFlowInfo: proto.Message?.ButtonsMessage?.Button?.NativeFlowInfo,
  ButtonsMessageButtonType: proto.Message?.ButtonsMessage?.Button?.Type,
  ButtonsMessageHeaderType: proto.Message?.ButtonsMessage?.HeaderType,

  ButtonsResponseMessage: proto.Message?.ButtonsResponseMessage,

  InteractiveResponseMessage: proto.Message?.InteractiveResponseMessage,
  InteractiveResponseMessageBody: proto.Message?.InteractiveResponseMessage?.Body,
  InteractiveResponseMessageNativeFlowResponseMessage: proto.Message?.InteractiveResponseMessage?.NativeFlowResponseMessage,

  ListMessage: proto.Message?.ListMessage,
  ListMessageSection: proto.Message?.ListMessage?.Section,
  ListMessageRow: proto.Message?.ListMessage?.Row,
  ListMessageListType: proto.Message?.ListMessage?.ListType,

  ListResponseMessage: proto.Message?.ListResponseMessage,

  TemplateMessage: proto.Message?.TemplateMessage,
  TemplateMessageHydratedFourRowTemplate: proto.Message?.TemplateMessage?.HydratedFourRowTemplate,
  TemplateMessageFourRowTemplate: proto.Message?.TemplateMessage?.FourRowTemplate,

  // ===== Poll =====
  PollCreationMessage: proto.Message?.PollCreationMessage,
  PollCreationMessageOption: proto.Message?.PollCreationMessage?.Option,
  PollContentType: proto.PollContentType,
  PollType: proto.PollType,
  PollUpdateMessage: proto.Message?.PollUpdateMessage,
  PollResultSnapshotMessage: proto.Message?.PollResultSnapshotMessage,

  // ===== AI Rich =====
  AIRichResponseMessage: proto.Message?.AIRichResponseMessage,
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

  // ===== ContextInfo =====
  ContextInfo: proto.ContextInfo,
  ContextInfoAdReplyInfo: proto.ContextInfo?.AdReplyInfo,
  ContextInfoExternalAdReplyInfo: proto.ContextInfo?.ExternalAdReplyInfo,
  ContextInfoForwardedNewsletterMessageInfo: proto.ContextInfo?.ForwardedNewsletterMessageInfo,
  ContextInfoGroupMention: proto.GroupMention,
  ContextInfoStatusAttributionType: proto.ContextInfo?.StatusAttributionType,
  ContextInfoStatusSourceType: proto.ContextInfo?.StatusSourceType,
  ContextInfoPairedMediaType: proto.ContextInfo?.PairedMediaType,
  ContextInfoQuotedType: proto.ContextInfo?.QuotedType,

  // ===== Protocol / Wrapper =====
  ProtocolMessage: proto.Message?.ProtocolMessage,
  ProtocolMessageType: proto.Message?.ProtocolMessage?.Type,
  ProtocolMessageChatThemeSetting: proto.Message?.ChatThemeSetting,
  ProtocolMessageChatDefaultWallpaper: proto.Message?.ChatDefaultWallpaper,
  ProtocolMessageChatSolidColorWallpaper: proto.Message?.ChatSolidColorWallpaper,
  ProtocolMessageChatStockImageWallpaper: proto.Message?.ChatStockImageWallpaper,
  ProtocolMessageChatCustomImageWallpaper: proto.Message?.ChatCustomImageWallpaper,
  ProtocolMessageChatAnimatedWallpaper: proto.Message?.ChatAnimatedWallpaper,
  FutureProofMessage: proto.Message?.FutureProofMessage,
  GroupStatusMessageV2: proto.Message?.groupStatusMessageV2,
  GroupStatusMessage: proto.Message?.groupStatusMessage,
  GroupStatusMentionMessage: proto.Message?.groupStatusMentionMessage,
  GroupMentionedMessage: proto.Message?.groupMentionedMessage,
  StatusMentionMessage: proto.Message?.statusMentionMessage,

  // ===== App state / Setting =====
  ChatLockSettings: proto.ChatLockSettings,
  GlobalSettings: proto.GlobalSettings,
  Conversation: proto.Conversation,
  DeviceCapabilities: proto.DeviceCapabilities,
  DeviceProps: proto.DeviceProps,
  DisappearingMode: proto.DisappearingMode,
  EphemeralSetting: proto.EphemeralSetting,
  LimitSharing: proto.LimitSharing,
  ACP2Setting: proto.ACP2Setting,

  // ===== Bot / AI metadata =====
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

  // ===== Group / Contact / Invite =====
  GroupInviteMessage: proto.Message?.GroupInviteMessage,
  GroupParticipant: proto.GroupParticipant,
  GroupParticipantRank: proto.GroupParticipant?.Rank,
  GroupRootKey: proto.GroupRootKey,
  GroupRootKeyShare: proto.GroupRootKeyShare,
  NewsletterAdminInviteMessage: proto.Message?.NewsletterAdminInviteMessage,
  NewsletterFollowerInviteMessage: proto.Message?.NewsletterFollowerInviteMessage,
  InlineContact: proto.InlineContact,
  MemberLabel: proto.MemberLabel,

  // ===== Reaction / Event / Payment =====
  ReactionMessage: proto.Message?.ReactionMessage,
  EncReactionMessage: proto.Message?.EncReactionMessage,
  EventMessage: proto.Message?.EventMessage,
  EventInviteMessage: proto.Message?.EventInviteMessage,
  EventResponseMessage: proto.Message?.EventResponseMessage,
  EventResponseType: proto.Message?.EventResponseMessage?.EventResponseType,
  PaymentInviteMessage: proto.Message?.PaymentInviteMessage,
  PaymentInviteServiceType: proto.Message?.PaymentInviteMessage?.ServiceType,
  PaymentDetailsMessage: proto.Message?.PaymentDetailsMessage,
  PaymentReminderMessage: proto.Message?.PaymentReminderMessage,
  OrderMessage: proto.Message?.OrderMessage,
  InvoiceMessage: proto.Message?.InvoiceMessage,
  ProductMessage: proto.Message?.ProductMessage,
  SendPaymentMessage: proto.Message?.SendPaymentMessage,
  RequestPaymentMessage: proto.Message?.RequestPaymentMessage,

  // ===== Call / Location request =====
  Call: proto.Message?.Call,
  CallLogMessage: proto.Message?.CallLogMessage,
  BCallMessage: proto.Message?.BCallMessage,
  ScheduledCallCreationMessage: proto.Message?.ScheduledCallCreationMessage,
  ScheduledCallEditMessage: proto.Message?.ScheduledCallEditMessage,
  RequestLocationMessage: proto.Message?.RequestLocationMessage,
  RequestLocationUpdateMessage: proto.Message?.RequestLocationUpdateMessage,

  // ===== Misc =====
  ReactionMessageKey: proto.MessageKey,
  MessageContextInfo: proto.MessageContextInfo,
  MessageAssociation: proto.MessageAssociation,
  MessageAssociationAssociationType: proto.MessageAssociation?.AssociationType,
  MessageHistoryBundle: proto.Message?.MessageHistoryBundle,
  MessageHistoryNotice: proto.Message?.MessageHistoryNotice,
  CommentMessage: proto.Message?.CommentMessage,
  PinInChatMessage: proto.Message?.PinInChatMessage,
  KeepInChatMessage: proto.Message?.KeepInChatMessage,
  MusicMessage: proto.Message?.MusicMessage,
  EmbeddedMusic: proto.EmbeddedMusic,
  EmbeddedMessage: proto.EmbeddedMessage,
  EmbeddedContent: proto.EmbeddedContent,
  PlaceholderMessage: proto.Message?.PlaceholderMessage,
  SecretEncryptedMessage: proto.Message?.SecretEncryptedMessage,
  ConditionalRevealMessage: proto.Message?.ConditionalRevealMessage,
  StatusNotificationMessage: proto.Message?.StatusNotificationMessage,
  StatusQuestionAnswerMessage: proto.Message?.StatusQuestionAnswerMessage,
  StatusQuotedMessage: proto.Message?.StatusQuotedMessage,
  StatusStickerInteractionMessage: proto.Message?.StatusStickerInteractionMessage,
  StatusLinkPreviewMetadata: proto.Message?.StatusLinkPreviewMetadata,

  // ===== Enum global =====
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

export const lookup = (name) => Schema[name] || proto[name] || null;

export const hasField = (messageName, fieldName) => {
  const m = Schema[messageName] || proto[messageName];
  return !!(m && m.fields && m.fields[fieldName]);
};

export default Schema;
