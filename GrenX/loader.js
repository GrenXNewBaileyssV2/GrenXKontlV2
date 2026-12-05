// GrenX/loader.js
let _cache = null
let _sock = null

export function registerSocket(sock) {
  if (!sock || typeof sock.sendMessage !== 'function') {
    throw new Error('[GrenX] Socket tidak valid.')
  }
  _sock = sock
}

export async function getMB() {
  if (!_sock) throw new Error('[GrenX] registerSocket dulu.')

  // Cache direset manual via resetLoader() kalau tuan tambah file baru
  if (_cache) return _cache

  const modules = [
    'button', 'url-button', 'list', 'carousel',
    'copy-code', 'call-button', 'combined', 'airich',
    // ← tambah file baru di sini TANPA sentuh index.js bot
  ]

  _cache = {}
  for (const name of modules) {
    try {
      const mod = await import(`./${name}.js`)
      for (const [clsName, cls] of Object.entries(mod)) {
        if (typeof cls === 'function' && cls.prototype) {
          _cache[clsName] = () => new cls(_sock)
        }
      }
    } catch (e) {
      console.warn(`[GrenX] skip ${name}.js:`, e.message)
    }
  }
  return _cache
}

export function resetLoader() {
  _cache = null
  _sock = null
}
