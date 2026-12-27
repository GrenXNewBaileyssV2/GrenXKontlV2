export const buildNativeFlow = (buttons = [], params = {}) => ({
  nativeFlowMessage: {
    buttons: buttons.map(b => ({
      name: b.name,
      buttonParamsJson: typeof b.buttonParamsJson === "string"
        ? b.buttonParamsJson
        : JSON.stringify(b.buttonParamsJson || {})
    })),
    messageParamsJson: JSON.stringify(params)
  }
});

export const buildInteractive = (opts = {}) => ({
  interactiveMessage: {
    header: { title: opts.title || "", subtitle: opts.subtitle || "" },
    body: { text: opts.body || "" },
    footer: { text: opts.footer || "" },
    ...buildNativeFlow(opts.buttons, opts.params),
    contextInfo: {
      isForwarded: true,
      forwardingScore: 1,
      forwardOrigin: 4,
      messageSecret: crypto.randomBytes(32)
    }
  }
});

export const buildBotForwarded = (unifiedData, opts = {}) => ({
  messageContextInfo: {
    deviceListMetadata: {},
    deviceListMetadataVersion: 2,
    messageSecret: crypto.randomBytes(32)
  },
  botForwardedMessage: {
    message: {
      richResponseMessage: {
        messageType: opts.messageType || 1,
        unifiedResponse: { data: unifiedData },
        contextInfo: {
          isForwarded: true,
          forwardingScore: 1,
          forwardOrigin: 4,
          caption: opts.caption || "",
          mimetype: opts.mimetype || "text/html",
          fileName: opts.fileName || "XGren.html",
          mediaType: opts.mediaType || 2,
          messageSecret: crypto.randomBytes(32)
        }
      }
    }
  }
});

export default { buildNativeFlow, buildInteractive, buildBotForwarded };
