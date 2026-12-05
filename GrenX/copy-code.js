// GrenX/copy-code.js
// Wrapper → sock.sendCopyCodeMessage

export class CopyCode {
  constructor(sock) {
    if (!sock || typeof sock.sendCopyCodeMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak punya sendCopyCodeMessage.')
    }
    this.sock = sock
    this._text = ''
    this._code = ''
    this._buttonText = 'Salin kode'
    this._footer = ''
  }

  setText(text) {
    if (!text) throw new Error('[GrenX] CopyCode.setText butuh teks.')
    this._text = text
    return this
  }

  setCode(code) {
    if (!code) throw new Error('[GrenX] CopyCode.setCode butuh kode.')
    this._code = String(code)
    return this
  }

  setButtonText(txt) {
    if (!txt) throw new Error('[GrenX] CopyCode.setButtonText butuh teks.')
    this._buttonText = txt
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] CopyCode.send butuh jid.')
    if (!this._code) throw new Error('[GrenX] CopyCode: kode belum di-set.')
    return this.sock.sendCopyCodeMessage(
      jid,
      this._text || 'Kode:',
      this._code,
      this._buttonText,
      { footer: this._footer || '' }
    )
  }
}
