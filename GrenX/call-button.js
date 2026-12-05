// GrenX/call-button.js
// Wrapper → sock.sendCallButtonMessage(jid, text, phone, buttonText)
// README GrenX: signature 4 argumen, TIDAK ada footer.

export class CallButton {
  constructor(sock) {
    if (!sock || typeof sock.sendCallButtonMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak punya sendCallButtonMessage.')
    }
    this.sock = sock
    this._text = ''
    this._phone = ''
    this._buttonText = 'Telepon'
  }

  setText(text) {
    if (!text) throw new Error('[GrenX] CallButton.setText butuh teks.')
    this._text = text
    return this
  }

  setPhone(phone) {
    if (!phone) throw new Error('[GrenX] CallButton.setPhone butuh nomor.')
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

  async send(jid) {
    if (!jid) throw new Error('[GrenX] CallButton.send butuh jid.')
    if (!this._phone) throw new Error('[GrenX] CallButton: nomor belum di-set.')
    // ✅ 4 argumen saja, sesuai README GrenX
    return this.sock.sendCallButtonMessage(
      jid,
      this._text || 'Hubungi:',
      this._phone,
      this._buttonText
    )
  }
}
