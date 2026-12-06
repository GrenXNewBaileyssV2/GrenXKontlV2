/**
 * GrenX/anti-ban.js
 * Anti-Ban Sender — FINAL FIX untuk GrenXKontlV2
 *
 * DAFTAR BUG YANG DIPERBAIKI:
 * [BUG-1] 429 dianggap banned → false positive, socket dilepas sia-sia
 * [BUG-2] Cooldown key selalu sama (risiko_keband) → 401 & 403 saling tabrak
 * [BUG-3] source & detail tidak dipakai → info debug hilang
 * [BUG-4] readStatusCode tidak baca error.data.statusCode
 * [BUG-5] Guard sock.ev tidak eksplisit
 * [BUG-6] warningCooldown tidak pernah dibersihkan (memory leak jangka panjang)
 * [BUG-7] state.released tidak di-reset meski window 24 jam lewat
 */

/* ================= KONSTANTA ================= */
const LOGGED_OUT_STATUS_CODE = 401
const WARNING_STATUS_CODES = new Set([LOGGED_OUT_STATUS_CODE, 403])
const RATE_LIMIT_STATUS_CODES = new Set([429])

const LEVEL_LABELS = {
  safe: 'AMAN',
  warning: 'WASPADA',
  danger: 'BAHAYA',
  critical: 'KRITIS'
}

const VIOLATION_WINDOW_MS = 24 * 60 * 60 * 1000
const WARNING_REASON = 'risiko_keband'
const RATE_LIMIT_REASON = 'rate_limit'

const WARNING_MESSAGE = (senderId) =>
  `Nomor ${senderId ?? '-'} dilepas otomatis karena terdeteksi bakalan keband ` +
  `kalau diteruskan. Segera ganti dengan nomor baru.`

const RATE_LIMIT_MESSAGE = (senderId) =>
  `Nomor ${senderId ?? '-'} kena rate-limit (429). Kurangi frekuensi kirim, ` +
  `jangan lepas sender dulu.`

/* ================= STATE ================= */
const createInitialState = () => ({
  violations: 0,
  warnings: 0,
  lastViolationAt: null,
  lastWarningAt: null,
  lastReason: null,
  lastMessage: null,
  level: 'safe',
  released: false,
  lastSource: null,
  lastStatusCode: null
})

/* ================= HELPER ================= */
export function computeSafetyLevel(warnings, lastWarningAt) {
  if (warnings <= 0 || lastWarningAt === null) return 'safe'
  if (Date.now() - lastWarningAt >= VIOLATION_WINDOW_MS) return 'safe'
  if (warnings >= 3) return 'critical'
  if (warnings === 2) return 'danger'
  return 'warning'
}

export function isWarningStatusCode(code) {
  if (code === undefined || code === null) return false
  return WARNING_STATUS_CODES.has(code)
}

export function isRateLimitStatusCode(code) {
  if (code === undefined || code === null) return false
  return RATE_LIMIT_STATUS_CODES.has(code)
}

export function buildWarningPayload(senderId, level, extra = {}) {
  return {
    senderWarning: true,
    senderReleased: true,
    reason: WARNING_REASON,
    message: `[Anti-Ban][${level.toUpperCase()}] ${WARNING_MESSAGE(senderId)}`,
    level,
    timestamp: new Date(),
    ...extra
  }
}

export function buildRateLimitPayload(senderId, extra = {}) {
  return {
    senderWarning: true,
    senderReleased: false,
    reason: RATE_LIMIT_REASON,
    message: `[Anti-Ban][RATE-LIMIT] ${RATE_LIMIT_MESSAGE(senderId)}`,
    level: 'warning',
    timestamp: new Date(),
    ...extra
  }
}

export function renderSafetyPanel(state, senderId) {
  const label = LEVEL_LABELS[state.level] ?? state.level
  const status = state.released ? `${label} (DILEPAS)` : label
  const lastWarning = state.lastWarningAt
    ? new Date(state.lastWarningAt).toISOString().slice(0, 19).replace('T', ' ')
    : '-'
  const notif = state.lastMessage ?? WARNING_MESSAGE(senderId)

  const wrapped = []
  const maxLen = 44
  let line = ''
  for (const word of notif.split(' ')) {
    if ((line + ' ' + word).trim().length > maxLen) {
      wrapped.push(line.trim())
      line = word
    } else {
      line = (line + ' ' + word).trim()
    }
  }
  if (line) wrapped.push(line.trim())

  const lines = [
    '╔══════════════════════════════════════════════╗',
    '║        PANEL ANTI-BAN SENDER                 ║',
    '╠══════════════════════════════════════════════╣',
    `║ Sender        : ${(senderId ?? '-').padEnd(29)}║`,
    `║ Status        : ${String(status).padEnd(29)}║`,
    `║ Peringatan    : ${String(state.warnings).padEnd(29)}║`,
    `║ Alasan        : ${String(state.lastReason ?? '-').slice(0, 29).padEnd(29)}║`,
    `║ Warn terakhir : ${lastWarning}`.padEnd(48) + '║',
    '╠══════════════════════════════════════════════╣',
    '║ NOTIFIKASI:                                  ║',
    ...wrapped.map((w) => `║ ${w.padEnd(44)} ║`),
    '╚══════════════════════════════════════════════╝'
  ]
  return lines.join('\n')
}

/* ================= CLASS ================= */
export class AntiBanSender {
  state = createInitialState()
  ended = false
  warningCooldown = new Map()

  constructor(senderId, endSocket, opts = {}) {
    this.senderId = senderId
    this.endSocket = endSocket
    this.onWarning = opts.onWarning
    this.onLevelChange = opts.onLevelChange
    this.onPanel = opts.onPanel
    this.disconnectDelayMs = opts.disconnectDelayMs ?? 0
    this.warningCooldownMs = opts.warningCooldownMs ?? 60_000
    this.windowMs = opts.windowMs ?? VIOLATION_WINDOW_MS
  }

  getState() {
    return { ...this.state }
  }

  getLevel() {
    return this.state.level
  }

  isReleased() {
    return this.state.released === true
  }

  getWarningCount() {
    return this.state.warnings
  }

  /**
   * [BUG-3 FIX] inspect sekarang meneruskan source, detail, statusCode
   *             ke handler masing-masing.
   */
  inspect(source, detail, statusCode) {
    if (this.ended) return null
    this._pruneCooldown()

    if (isWarningStatusCode(statusCode)) {
      return this._handleWarning(source, detail, statusCode)
    }
    if (isRateLimitStatusCode(statusCode)) {
      return this._handleRateLimit(source, detail, statusCode)
    }
    return null
  }

  reset() {
    this.state = createInitialState()
    this.ended = false
    this.warningCooldown.clear()
  }

  /**
   * [BUG-6 FIX] Bersihkan entri cooldown yang sudah kadaluarsa
   *             agar tidak memory leak di bot yang jalan lama.
   */
  _pruneCooldown() {
    const now = Date.now()
    for (const [key, ts] of this.warningCooldown) {
      if (now - ts >= this.warningCooldownMs) {
        this.warningCooldown.delete(key)
      }
    }
  }

  /**
   * [BUG-7 FIX] Kalau window 24 jam lewat, reset released & level
   *             supaya sender bisa dipakai lagi (tidak stuck dilepas).
   */
  _refreshWindow() {
    if (!this.state.lastWarningAt) return
    if (Date.now() - this.state.lastWarningAt < this.windowMs) return

    this.state.warnings = 0
    this.state.lastWarningAt = null
    this.state.lastReason = null
    this.state.lastMessage = null
    this.state.released = false
    this.state.level = 'safe'
    this.ended = false
    this.warningCooldown.clear()
  }

  _handleWarning(source, detail, statusCode) {
    this._refreshWindow()

    const now = Date.now()
    // [BUG-2 FIX] Cooldown per status code, bukan satu key global
    const key = `${WARNING_REASON}:${statusCode}`
    const last = this.warningCooldown.get(key) ?? 0
    if (now - last < this.warningCooldownMs) return null
    this.warningCooldown.set(key, now)

    const message = WARNING_MESSAGE(this.senderId)

    this.state.warnings += 1
    this.state.lastWarningAt = now
    // [BUG-3 FIX] Simpan source + statusCode asli untuk debug
    this.state.lastReason = `${source}:${statusCode}`
    this.state.lastMessage = message
    this.state.lastSource = source
    this.state.lastStatusCode = statusCode
    this.state.released = true
    this.state.level = computeSafetyLevel(
      this.state.warnings,
      this.state.lastWarningAt
    )

    // [BUG-3 FIX] Payload bawa source, detail, statusCode
    const payload = buildWarningPayload(this.senderId, this.state.level, {
      source,
      detail,
      statusCode
    })

    this._emitPanel()
    console.warn(payload.message)
    this.onWarning?.(payload)
    this.onLevelChange?.(this.state.level, this.getState())

    this.ended = true
    this._scheduleDisconnect('warning_release')
    return payload
  }

  _handleRateLimit(source, detail, statusCode) {
    const now = Date.now()
    const key = `${RATE_LIMIT_REASON}:${statusCode}`
    const last = this.warningCooldown.get(key) ?? 0
    if (now - last < this.warningCooldownMs) return null
    this.warningCooldown.set(key, now)

    // [BUG-1 FIX] 429 TIDAK melepas socket, hanya warning
    this.state.lastReason = `${source}:${statusCode}`
    this.state.lastMessage = RATE_LIMIT_MESSAGE(this.senderId)
    this.state.lastSource = source
    this.state.lastStatusCode = statusCode

    const payload = buildRateLimitPayload(this.senderId, {
      source,
      detail,
      statusCode
    })

    console.warn(payload.message)
    this.onWarning?.(payload)
    return payload
  }

  _emitPanel() {
    const panel = renderSafetyPanel(this.state, this.senderId)
    console.error('\n' + panel + '\n')
    this.onPanel?.(panel, this.getState())
  }

  _scheduleDisconnect(reason) {
    if (this.disconnectDelayMs <= 0) {
      this._safeEnd(reason)
      return
    }
    const timer = setTimeout(() => this._safeEnd(reason), this.disconnectDelayMs)
    if (typeof timer.unref === 'function') timer.unref()
  }

  _safeEnd(reason) {
    try {
      this.endSocket(reason)
    } catch {
      try {
        this.endSocket(undefined)
      } catch {}
    }
  }
}

/* ================= ATTACH ================= */
export function attachAntiBan(sock, senderId, opts = {}) {
  // [BUG-5 FIX] Guard eksplisit
  if (!sock?.ev) throw new Error('[anti-ban] sock.ev tidak ditemukan')

  const manager = new AntiBanSender(
    senderId,
    (reason) => {
      try {
        sock.end(new Error(`anti-ban:${reason}`))
      } catch {
        try {
          sock.end(undefined)
        } catch {}
      }
    },
    opts
  )

  const emit = (payload, base = {}) => {
    if (!payload) return
    try {
      sock.ev.emit('connection.update', { ...base, senderWarning: payload })
    } catch {}
  }

  const handle = (source, detail, statusCode, base) => {
    const payload = manager.inspect(source, detail, statusCode)
    if (payload) emit(payload, base)
  }

  const readStatusCode = (value) => {
    // [BUG-4 FIX] Tambah data.statusCode & response.statusCode
    const raw = value?.statusCode
      ?? value?.output?.statusCode
      ?? value?.data?.statusCode
      ?? value?.attrs?.code
      ?? value?.response?.statusCode
      ?? value?.code
    if (raw === undefined || raw === null || raw === '') return undefined
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : undefined
  }

  const onConnectionUpdate = (update) => {
    if (!update || update.connection !== 'close') return
    const statusCode = readStatusCode(update?.lastDisconnect?.error)
    if (statusCode !== undefined) {
      handle('connection_close', update.lastDisconnect, statusCode, update)
    }
  }

  const onFailure = (detail) => {
    const statusCode = readStatusCode(detail)
    if (statusCode !== undefined) handle('failure', detail, statusCode)
  }

  let attached = true
  const detach = () => {
    if (!attached) return
    attached = false
    const remove = sock.ev?.off?.bind(sock.ev) ?? sock.ev?.removeListener?.bind(sock.ev)
    remove?.('connection.update', onConnectionUpdate)
    remove?.('CB:failure', onFailure)
    manager.warningCooldown.clear()
  }

  try {
    sock.ev.on('connection.update', onConnectionUpdate)
    sock.ev.on?.('CB:failure', onFailure)
  } catch {
    detach()
  }

  manager.detach = detach
  return manager
}
