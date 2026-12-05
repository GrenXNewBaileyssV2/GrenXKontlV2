// GrenX/list.js
// Wrapper → sock.sendListMessage

export class List {
  constructor(sock) {
    if (!sock || typeof sock.sendListMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak punya sendListMessage.')
    }
    this.sock = sock
    this._text = ''
    this._buttonText = 'Pilih'
    this._footer = ''
    this._sections = []
  }

  setText(text) {
    if (!text) throw new Error('[GrenX] List.setText butuh teks.')
    this._text = text
    return this
  }

  setButtonText(txt) {
    if (!txt) throw new Error('[GrenX] List.setButtonText butuh teks.')
    this._buttonText = txt
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  addSection(title, rows) {
    if (!title) throw new Error('[GrenX] List.addSection butuh title.')
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('[GrenX] List.addSection butuh rows array tidak kosong.')
    }
    for (const r of rows) {
      if (!r.id || !r.title) {
        throw new Error('[GrenX] List row butuh id DAN title.')
      }
    }
    this._sections.push({ title, rows })
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] List.send butuh jid.')
    if (this._sections.length === 0) {
      throw new Error('[GrenX] List: minimal 1 section sebelum send().')
    }
    return this.sock.sendListMessage(jid, {
      text: this._text || 'Menu',
      buttonText: this._buttonText,
      footer: this._footer || '',
      sections: this._sections,
    })
  }
}
