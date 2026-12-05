// GrenX/url-button.js
// Wrapper → sock.sendUrlButtonsMessage

export class UrlButton {
  constructor(sock) {
    if (!sock || typeof sock.sendUrlButtonsMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak punya sendUrlButtonsMessage.')
    }
    this.sock = sock
    this._text = ''
    this._footer = ''
    this._buttons = []
  }

  setText(text) {
    if (!text) throw new Error('[GrenX] UrlButton.setText butuh teks.')
    this._text = text
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  addUrl(displayText, url) {
    if (this._buttons.length >= 3) {
      throw new Error('[GrenX] UrlButton: maksimal 3 tombol.')
    }
    if (!displayText) throw new Error('[GrenX] UrlButton.addUrl butuh displayText.')
    if (!/^https?:\/\//i.test(url || '')) {
      throw new Error('[GrenX] UrlButton.addUrl hanya menerima URL http/https.')
    }
    this._buttons.push({ displayText, url })
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] UrlButton.send butuh jid.')
    if (this._buttons.length === 0) {
      throw new Error('[GrenX] UrlButton: minimal 1 URL sebelum send().')
    }
    return this.sock.sendUrlButtonsMessage(
      jid,
      this._text || 'Buka:',
      this._buttons,
      { footer: this._footer || '' }
    )
  }
}
