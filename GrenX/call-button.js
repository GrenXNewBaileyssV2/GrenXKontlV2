// GrenX/call-button.js
// Wrapper → sock.sendCallButtonMessage

export class CallButton {
  constructor(sock) {
    if (!sock || typeof sock.sendCallButtonMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak punya sendCallButtonMessage.')
    }
    this.sock = sock
    this._text = ''
    this._phone = ''
    this._buttonText = 'Telepon'
    this._footer = ''
  }

  setText(text) {
    if (!text) throw new Error('[GrenX] CallButton.setText butuh teks.')
    this._text = text
    return this
  }

  setPhone(phone) {
    if (!phone) throw new Error('[GrenX] CallButton.setPhone butuh nomor.')
    // Format: +62... atau 62...
    const normalized = String(phone).trim()
    if (!/^\+?\d{6,15}$/.test(normalized)) {
      throw new Error('[GrenX] CallButton: nomor tidak valid (6–15 digit, boleh diawali +).')
    }
    this._phone = normalized
    return this
  }

  setButtonText(txt) {
    if (!txt) throw new Error('[GrenX] CallButton.setButtonText butuh teks.')
    this._buttonText = txt
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] CallButton.send butuh jid.')
    if (!this._phone) throw new Error('[GrenX] CallButton: nomor belum di-set.')
    return this.sock.sendCallButtonMessage(
      jid,
      this._text || 'Hubungi:',
      this._phone,
      this._buttonText,
      { footer: this._footer || '' }
    )
  }
}
