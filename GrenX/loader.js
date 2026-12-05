// GrenX/loader.js
let _mod = null
let _sock = null

export function registerSocket(sock) {
  if (!sock || typeof sock.sendMessage !== 'function') {
    throw new Error('[GrenX] Socket tidak valid.')
  }
  _sock = sock
}

export function isRegistered() {
  return _sock !== null
}

export function isLoaded() {
  return _mod !== null
}

export async function getMB() {
  if (!_sock) throw new Error('[GrenX] Panggil registerSocket(sock) dulu.')
  if (!_mod) {
    const m = await import('./index.js')
    _mod = {
      Button:     () => new m.Button(_sock),
      UrlButton:  () => new m.UrlButton(_sock),
      List:       () => new m.List(_sock),
      Carousel:   () => new m.Carousel(_sock),
      CopyCode:   () => new m.CopyCode(_sock),
      CallButton: () => new m.CallButton(_sock),
      Combined:   () => new m.Combined(_sock),
      AIRich:     () => new m.AIRich(_sock),
    }
    console.log('[GrenX] module dimuat')
  }
  return _mod
}

/**
 * Reset cache (untuk testing/reconnect).
 */
export function resetLoader() {
  _mod = null
  _sock = null
}
