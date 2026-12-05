// GrenX/button.js
// Wrapper → sock.sendQuickReplyMessage (native-flow quick reply)
// Maks 3 tombol, sesuai batas native flow WhatsApp.

export class Button {
  constructor(sock) {
    if (!sock || typeof sock.sendQuickReplyMessage !== 'function') {
      throw new Error(
        '[GrenX] Socket tidak punya sendQuickReplyMessage. ' +
        'Pastikan pakai GrenXKontlV2 versi 1.1.0+.'
      )
    }
    this.sock = sock
    this._title = ''
    this._footer = ''
    this._buttons = []
  }

  setTitle(title) {
    if (!title) throw new Error('[GrenX] Button.setTitle butuh teks.')
    this._title = title
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  addReply(displayText, id) {
    if (this._buttons.length >= 3) {
      throw new Error('[GrenX] Button: maksimal 3 tombol (batas native flow WhatsApp).')
    }
    if (!displayText || !id) {
      throw new Error('[GrenX] Button.addReply butuh displayText DAN id.')
    }
    this._buttons.push({ id, displayText })
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] Button.send butuh jid.')
    if (this._buttons.length === 0) {
      throw new Error('[GrenX] Button: minimal 1 tombol sebelum send().')
    }
    return this.sock.sendQuickReplyMessage(
      jid,
      this._title || 'Pilih:',
      this._buttons,
      { footer: this._footer || '' }
    )
  }
}
