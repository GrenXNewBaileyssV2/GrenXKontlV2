// GrenX/airich.js
// Rich text sederhana (GrenX tidak punya AIRich bawaan).
// Output: teks kaya via extendedTextMessage — aman, tidak butuh proto khusus.

export class AIRich {
  constructor(sock) {
    if (!sock || typeof sock.sendMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak valid untuk AIRich.')
    }
    this.sock = sock
    this._sections = []
    this._footer = ''
  }

  addText(text) {
    if (!text) throw new Error('[GrenX] AIRich.addText butuh teks.')
    this._sections.push({ type: 'text', value: String(text) })
    return this
  }

  addBold(text) {
    if (!text) throw new Error('[GrenX] AIRich.addBold butuh teks.')
    this._sections.push({ type: 'text', value: `*${text}*` })
    return this
  }

  addItalic(text) {
    if (!text) throw new Error('[GrenX] AIRich.addItalic butuh teks.')
    this._sections.push({ type: 'text', value: `_${text}_` })
    return this
  }

  addCode(text) {
    if (!text) throw new Error('[GrenX] AIRich.addCode butuh teks.')
    this._sections.push({ type: 'text', value: '```' + text + '```' })
    return this
  }

  addQuote(text) {
    if (!text) throw new Error('[GrenX] AIRich.addQuote butuh teks.')
    this._sections.push({ type: 'text', value: '> ' + text })
    return this
  }

  addDivider() {
    this._sections.push({ type: 'divider' })
    return this
  }

  addBullet(items) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('[GrenX] AIRich.addBullet butuh array tidak kosong.')
    }
    const lines = items.map((it) => `• ${it}`).join('\n')
    this._sections.push({ type: 'text', value: lines })
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  _buildBody() {
    const parts = []
    for (const s of this._sections) {
      if (s.type === 'text') parts.push(s.value)
      else if (s.type === 'divider') parts.push('─────────────')
    }
    return parts.join('\n')
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] AIRich.send butuh jid.')
    if (this._sections.length === 0) {
      throw new Error('[GrenX] AIRich: belum ada konten sebelum send().')
    }
    const body = this._buildBody()
    const payload = { text: body }
    if (this._footer) payload.footer = this._footer
    return this.sock.sendMessage(jid, payload)
  }
}
