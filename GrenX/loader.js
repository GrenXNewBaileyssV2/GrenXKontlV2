import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

let _mod = null
let _sock = null

export function registerSocket(sock) {
  if (!sock || typeof sock.sendMessage !== 'function') {
    throw new Error('[GrenX] Socket tidak valid. Pastikan makeWASocket GrenX sudah jalan.')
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
  if (!_sock) {
    throw new Error('[GrenX] Panggil registerSocket(sock) dulu sebelum getMB().')
  }

  if (_mod) return _mod

  const files = readdirSync(__dirname).filter(
    (f) =>
      f.endsWith('.js') &&
      f !== 'loader.js' &&
      f !== 'index.js' &&
      !f.startsWith('_')
  )

  _mod = {}
  const loaded = []

  for (const file of files) {
    try {
      const mod = await import(`file://${join(__dirname, file)}`)
      for (const [name, value] of Object.entries(mod)) {
        if (typeof value === 'function' && value.prototype) {
          _mod[name] = () => new value(_sock)
          loaded.push(name)
        }
      }
    } catch (e) {
      console.warn(`[GrenX] skip ${file}:`, e.message)
    }
  }

  console.log('[GrenX] module dimuat:', loaded.join(', ') || '(kosong)')
  return _mod
}

export function resetLoader() {
  _mod = null
  _sock = null
}
