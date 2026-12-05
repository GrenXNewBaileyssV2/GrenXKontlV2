import { readFile } from 'node:fs/promises'

export class AudioSticker {
  constructor(sock) {
    if (!sock || typeof sock.sendMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak valid untuk AudioSticker.')
    }
    this.sock = sock
    this._buffer = null
    this._url = null
  }

  setBuffer(buffer) {
    if (!Buffer.isBuffer(buffer)) throw new Error('[GrenX] AudioSticker.setBuffer butuh Buffer.')
    this._buffer = buffer
    this._url = null
    return this
  }

  setUrl(url) {
    if (!url) throw new Error('[GrenX] AudioSticker.setUrl butuh URL.')
    this._url = url
    this._buffer = null
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] AudioSticker.send butuh jid.')
    if (!this._buffer && !this._url) throw new Error('[GrenX] AudioSticker: belum ada file yang di-set.')

    const payload = this._buffer
      ? { sticker: this._buffer }
      : { sticker: { url: this._url } }

    return this.sock.sendMessage(jid, payload)
  }
}
