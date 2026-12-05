// GrenX/carousel.js
// Wrapper → sock.sendCarouselMessage

export class Carousel {
  constructor(sock) {
    if (!sock || typeof sock.sendCarouselMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak punya sendCarouselMessage.')
    }
    this.sock = sock
    this._text = ''
    this._footer = ''
    this._cards = []
  }

  setText(text) {
    this._text = text
    return this
  }

  setFooter(footer) {
    this._footer = footer
    return this
  }

  addCard({ title, body, image, buttons }) {
    if (!title) throw new Error('[GrenX] Carousel.addCard butuh title.')
    if (buttons && !Array.isArray(buttons)) {
      throw new Error('[GrenX] Carousel card buttons harus array.')
    }
    this._cards.push({
      title,
      body: body || '',
      image: image || undefined,
      buttons: buttons || [],
    })
    return this
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] Carousel.send butuh jid.')
    if (this._cards.length === 0) {
      throw new Error('[GrenX] Carousel: minimal 1 card sebelum send().')
    }
    return this.sock.sendCarouselMessage(jid, {
      text: this._text || 'Produk',
      footer: this._footer || '',
      cards: this._cards,
    })
  }
}
