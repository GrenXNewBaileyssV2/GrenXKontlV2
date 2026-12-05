// GrenX/combined.js
// Wrapper → sock.sendCombinedButtonsMessage
// Gabungan beberapa tipe tombol dalam satu pesan.

export class Combined {
  constructor(sock) {
    if (!sock || typeof sock.sendCombinedButtonsMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak punya sendCombinedButtonsMessage.')
    }
    this.sock = sock
    this._text = ''
    this._footer = ''
    this._buttons = []
  }

  setText(text) {
    if (!text) throw new Error('[GrenX] Combined.setText butuh teks.')
    this._text = text
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  /**
   * Tambah tombol reply (quick reply).
   */
  addReply(displayText, id) {
    if (!displayText || !id) throw new Error('[GrenX] Combined.addReply butuh displayText DAN id.')
    this._buttons.push({ type: 'reply', displayText, id })
    return this
  }

  /**
   * Tambah tombol URL.
   */
  addUrl(displayText, url) {
    if (!displayText) throw new Error('[GrenX] Combined.addUrl butuh displayText.')
    if (!/^https?:\/\//i.test(url || '')) {
      throw new Error('[GrenX] Combined.addUrl hanya menerima URL http/https.')
    }
    this._buttons.push({ type: 'url', displayText, url })
    return this
  }

  /**
   * Tambah tombol copy code.
   */
  addCopy(displayText, code) {
    if (!displayText || !code) throw new Error('[GrenX] Combined.addCopy butuh displayText DAN code.')
    this._buttons.push({ type: 'copy', displayText, id: String(code) })
    return this
  }

  /**
   * Tambah tombol telepon.
   */
  addCall(displayText, phone) {
    if (!displayText || !phone) throw new Error('[GrenX] Combined.addCall butuh displayText DAN phone.')
    this._buttons.push({ type: 'call', displayText, id: String(phone) })
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] Combined.send butuh jid.')
    if (this._buttons.length === 0) {
      throw new Error('[GrenX] Combined: minimal 1 tombol sebelum send().')
    }
    if (this._buttons.length > 3) {
      throw new Error('[GrenX] Combined: maksimal 3 tombol.')
    }
    return this.sock.sendCombinedButtonsMessage(
      jid,
      this._text || 'Aksi:',
      this._buttons,
      { footer: this._footer || '' }
    )
  }
}
