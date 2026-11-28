const LOGGED_OUT_STATUS_CODE = 401
const WARNING_STATUS_CODES = new Set([LOGGED_OUT_STATUS_CODE, 403, 429])
const LEVEL_LABELS = { safe: 'AMAN', warning: 'WASPADA', danger: 'BAHAYA', critical: 'KRITIS' }
const VIOLATION_WINDOW_MS = 24 * 60 * 60 * 1000
const WARNING_REASON = 'risiko_keband'

const WARNING_MESSAGE = (senderId) =>
  `Nomor ${senderId ?? '-'} dilepas otomatis karena terdeteksi bakalan keband ` +
  `kalau diteruskan. Segera ganti dengan nomor baru.`

const createInitialState = () => ({
  violations: 0, warnings: 0, lastViolationAt: null, lastWarningAt: null,
  lastReason: null, lastMessage: null, level: 'safe', released: false
})

function computeSafetyLevel(warnings, lastWarningAt) {
  if (warnings <= 0 || lastWarningAt === null) return 'safe'
  if (Date.now() - lastWarningAt >= VIOLATION_WINDOW_MS) return 'safe'
  if (warnings >= 3) return 'critical'
  if (warnings === 2) return 'danger'
  return 'warning'
}

function isWarningStatusCode(code) {
  if (code === undefined || code === null) return false
  return WARNING_STATUS_CODES.has(code)
}

function buildWarningPayload(senderId, level) {
  return {
    senderWarning: true, senderReleased: true, reason: WARNING_REASON,
    message: `[Anti-Ban][${level.toUpperCase()}] ${WARNING_MESSAGE(senderId)}`,
    level, timestamp: new Date()
  }
}

function renderSafetyPanel(state, senderId) {
  const label = LEVEL_LABELS[state.level] ?? state.level
  const status = state.released ? `${label} (DILEPAS)` : label
  const lastWarning = state.lastWarningAt
    ? new Date(state.lastWarningAt).toISOString().slice(0, 19).replace('T', ' ') : '-'
  const notif = state.lastMessage ?? WARNING_MESSAGE(senderId)
  const wrapped = []; const maxLen = 44; let line = ''
  for (const word of notif.split(' ')) {
    if ((line + ' ' + word).trim().length > maxLen) { wrapped.push(line.trim()); line = word }
    else { line = (line + ' ' + word).trim() }
  }
  if (line) wrapped.push(line.trim())
  return [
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
  ].join('\n')
}

class AntiBanSender {
  state = createInitialState()
  ended = false
  warningCooldown = new Map()
  constructor(senderId, endSocket, opts = {}) {
    this.senderId = senderId; this.endSocket = endSocket; this.onWarning = opts.onWarning
    this.onLevelChange = opts.onLevelChange; this.onPanel = opts.onPanel
    this.disconnectDelayMs = opts.disconnectDelayMs ?? 0
    this.warningCooldownMs = opts.warningCooldownMs ?? 60_000
  }
  getState() { return { ...this.state } }
  getLevel() { return this.state.level }
  isReleased() { return this.state.released === true }
  getWarningCount() { return this.state.warnings }
  inspect(source, detail, statusCode) {
    if (this.ended) return null
    if (isWarningStatusCode(statusCode)) return this._handleWarning()
    return null
  }
  reset() { this.state = createInitialState(); this.ended = false; this.warningCooldown.clear() }
  _handleWarning() {
    const now = Date.now(); const last = this.warningCooldown.get(WARNING_REASON) ?? 0
    if (now - last < this.warningCooldownMs) return null
    this.warningCooldown.set(WARNING_REASON, now)
    const message = WARNING_MESSAGE(this.senderId)
    this.state.warnings += 1; this.state.lastWarningAt = now; this.state.lastReason = WARNING_REASON
    this.state.lastMessage = message; this.state.released = true
    this.state.level = computeSafetyLevel(this.state.warnings, this.state.lastWarningAt)
    const payload = buildWarningPayload(this.senderId, this.state.level)
    this._emitPanel(); console.warn(payload.message); this.onWarning?.(payload)
    this.onLevelChange?.(this.state.level, this.getState()); this.ended = true
    this._scheduleDisconnect('warning_release'); return payload
  }
  _emitPanel() {
    const panel = renderSafetyPanel(this.state, this.senderId)
    console.error('\n' + panel + '\n'); this.onPanel?.(panel, this.getState())
  }
  _scheduleDisconnect(reason) {
    if (this.disconnectDelayMs <= 0) { this._safeEnd(reason); return }
    const timer = setTimeout(() => this._safeEnd(reason), this.disconnectDelayMs)
    if (typeof timer.unref === 'function') timer.unref()
  }
  _safeEnd(reason) {
    try { this.endSocket(reason) } catch { try { this.endSocket(undefined) } catch {} }
  }
}

// ==========================================
// AUTO-DETEKSI SOCKET (PENGGANTI REQUIRE CACHE)
// ==========================================
global.AntiBanSender = AntiBanSender;

// Fungsi ini akan dipanggil otomatis oleh Baileys ketika ada koneksi baru
const originalSetMaxListeners = require('events').setMaxListeners;
require('events').setMaxListeners = function(n, ...emitters) {
    emitters.forEach(emitter => {
        if (emitter && !emitter.antiban && typeof emitter.on === 'function') {
            emitter.on('connection.update', (update) => {
                if (update.connection === 'open' && update.user?.id && !emitter.antiban) {
                    emitter.antiban = new AntiBanSender(
                        update.user.id,
                        (reason) => {
                            try { emitter.end(new Error(`anti-ban:${reason}`)) } catch { try { emitter.end(undefined) } catch {} }
                        },
                        {
                            disconnectDelayMs: 3000, warningCooldownMs: 60000,
                            onWarning: (w) => console.warn('[ANTIBAN]', w),
                            onLevelChange: (l) => console.log('[ANTIBAN] Level:', l),
                            onPanel: (p) => console.log('[ANTIBAN] Panel:\n', p)
                        }
                    );
                    
                    emitter.on('connection.update', (u) => {
                        if (u.connection === 'close') {
                            const code = u.lastDisconnect?.error?.output?.statusCode || u.lastDisconnect?.error?.statusCode;
                            if (code) emitter.antiban.inspect('connection_close', u.lastDisconnect, code);
                        }
                    });
                    
                    emitter.on?.('CB:failure', (detail) => {
                        const code = detail?.statusCode || detail?.output?.statusCode;
                        if (code) emitter.antiban.inspect('failure', detail, code);
                    });

                    console.log('[ANTIBAN] Sistem Keamanan Otomatis Aktif!');
                }
            });
        }
    });
    return originalSetMaxListeners(n, ...emitters);
};

console.log('[ANTIBAN] Modul berhasil dimuat dan siap memantau socket.');

module.exports = { AntiBanSender, computeSafetyLevel, isWarningStatusCode, buildWarningPayload, renderSafetyPanel }
