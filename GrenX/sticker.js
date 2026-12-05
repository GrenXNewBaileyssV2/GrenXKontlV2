// GrenX/sticker.js
export class Sticker {
  constructor(sock) {
    if (!sock || typeof sock.sendMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak valid untuk Sticker.')
    }
    this.sock = sock
  }

  async send(jid, buffer) {
    if (!jid) throw new Error('[GrenX] Sticker.send butuh jid.')
    if (!Buffer.isBuffer(buffer)) throw new Error('[GrenX] Sticker.send butuh Buffer.')
    return this.sock.sendMessage(jid, { sticker: buffer })
  }
}
