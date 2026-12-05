// GrenX/loader.js
let _mod = null
let _sock = null

export function registerSocket(sock) {
  if (!sock || typeof sock.sendMessage !== 'function') {
    throw new Error('[GrenX] Socket tidak valid.')
  }
  _sock = sock
}

export async function getMB() {
  if (!_sock) throw new Error('[GrenX] Panggil registerSocket(sock) dulu.')
  if (!_mod) {
    const m = await import('./index.js')   // ← tetap relatif, aman
    _mod = {
      Button:    () => new m.Button(_sock),
      List:      () => new m.List(_sock),
      UrlButton: () => new m.UrlButton(_sock),
      Carousel:  () => new m.Carousel(_sock),
    }
    console.log('[GrenX] module dimuat')
  }
  return _mod
}
