export const sendRichText = async (sock, target, text) => {
  return await sock.relayMessage(target, {
    extendedTextMessage: {
      text,
      matchedText: text,
      canonicalUrl: "",
      contextInfo: { isForwarded: true, forwardingScore: 1, forwardOrigin: 4, messageSecret: crypto.randomBytes(32) }
    }
  }, {});
};

export const sendRichImage = async (sock, target, url, caption) => {
  return await sock.relayMessage(target, {
    imageMessage: {
      url,
      mimetype: "image/jpeg",
      caption,
      contextInfo: { isForwarded: true, forwardingScore: 1, forwardOrigin: 4, messageSecret: crypto.randomBytes(32) }
    }
  }, {});
};

export const sendRichInteractive = async (sock, target, payload) => {
  return await sock.relayMessage(target, {
    interactiveMessage: {
      header: payload.header || { title: "", subtitle: "" },
      body: { text: payload.body || "" },
      footer: { text: payload.footer || "" },
      nativeFlowMessage: {
        buttons: payload.buttons || [],
        messageParamsJson: JSON.stringify(payload.params || {})
      },
      contextInfo: {
        isForwarded: true,
        forwardingScore: 1,
        forwardOrigin: 4,
        deviceListMetadata: {},
        messageSecret: crypto.randomBytes(32)
      }
    }
  }, { messageId: payload.messageId || "XGREN_" + Date.now() });
};

export const sendRichBotForwarded = async (sock, target, payload) => {
  return await sock.relayMessage(target, {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      messageSecret: crypto.randomBytes(32)
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: payload.messageType || 1,
          unifiedResponse: { data: payload.data },
          submessages: payload.submessages || [],
          contextInfo: {
            isForwarded: true,
            forwardingScore: 1,
            forwardOrigin: 4,
            caption: payload.caption || "",
            mimetype: payload.mimetype || "text/html",
            fileName: payload.fileName || "XGren.html",
            mediaType: payload.mediaType || 2,
            messageSecret: crypto.randomBytes(32)
          }
        }
      }
    }
  }, { messageId: payload.messageId || "XGREN_" + Date.now() });
};

export const sendRichCarousel = async (sock, target, payload) => {
  return await sock.relayMessage(target, {
    interactiveMessage: {
      header: { title: payload.title || "", subtitle: payload.subtitle || "" },
      body: { text: payload.body || "" },
      footer: { text: payload.footer || "" },
      carouselMessage: { cards: payload.cards || [] },
      contextInfo: { isForwarded: true, forwardingScore: 1, forwardOrigin: 4, messageSecret: crypto.randomBytes(32) }
    }
  }, { messageId: payload.messageId || "XGREN_" + Date.now() });
};

export default {
  sendRichText,
  sendRichImage,
  sendRichInteractive,
  sendRichBotForwarded,
  sendRichCarousel
};
