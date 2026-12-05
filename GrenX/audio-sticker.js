import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const execAsync = promisify(exec)

export class AudioSticker {
  constructor(sock) {
    if (!sock || typeof sock.sendMessage !== 'function') {
      throw new Error('[GrenX] Socket tidak valid untuk AudioSticker.')
    }
    this.sock = sock
    this._audioBuffer = null
  }

  // Set audio dari Buffer
  setBuffer(buffer) {
    if (!Buffer.isBuffer(buffer)) throw new Error('[GrenX] AudioSticker.setBuffer butuh Buffer.')
    this._audioBuffer = buffer
    return this
  }

  // Konversi ke stiker webp dengan audio
  async _convertToWebp() {
    const inputPath = join(tmpdir(), `audio_${Date.now()}.mp3`)
    const outputPath = join(tmpdir(), `sticker_${Date.now()}.webp`)

    try {
      await writeFile(inputPath, this._audioBuffer)

      // Perintah ffmpeg untuk audio sticker (maks 10 detik, format webp)
      const ffmpegCmd = `ffmpeg -i "${inputPath}" -t 10 -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2" -c:v libwebp -lossless 1 -q:v 60 -loop 0 -an -vsync 0 -s 512:512 "${outputPath}"`

      await execAsync(ffmpegCmd)
      return await readFile(outputPath)
    } finally {
      // Bersihkan file temporary
      await unlink(inputPath).catch(() => {})
      await unlink(outputPath).catch(() => {})
    }
  }

  async send(jid) {
    if (!jid) throw new Error('[GrenX] AudioSticker.send butuh jid.')
    if (!this._audioBuffer) throw new Error('[GrenX] AudioSticker: belum ada audio yang di-set.')

    const webpBuffer = await this._convertToWebp()

    // Gunakan audioStickerMessage jika didukung, atau fallback ke sticker biasa
    return this.sock.sendMessage(jid, { 
      sticker: webpBuffer 
    })
  }
}
