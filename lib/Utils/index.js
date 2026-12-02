// src/Utils/index.js

// Ekspor semua dari file yang TIDAK memiliki konflik nama
export * from './generics.js';
export * from './decode-wa-message.js';
export * from './messages.js';
export * from './messages-media.js';
export * from './signal.js';
export * from './noise-handler.js';
export * from './history.js';
export * from './chat-utils.js';
export * from './lt-hash.js';
export * from './auth-utils.js';
export * from './use-multi-file-auth-state.js';
export * from './use-sqlite-auth-state.js';
export * from './link-preview.js';
export * from './event-buffer.js';
export * from './process-message.js';
export * from './message-retry-manager.js';
export * from './browser-utils.js';
export * from './companion-reg-client-utils.js';
export * from './identity-change-handler.js';
export * from './stanza-ack.js';
export * from './message-composer.js';
export * from './rich-message-utils.js'; 
export * from './anti-ban-sender.js';
export * from './anti-crash.js';
export * from './anti-delete.js';
export * from './interactive-message.js';
export * from './business.js';
export * from './auto-reply.js';
export * from './message-helpers.js';
export * from './bot-compat.js';
export * from './message-search.js';
export * from './presence-tracker.js';
export * from './interactive-response.js';

// Ekspor semua dari file yang berpotensi konflik
export * from './crypto.js';
export * from './validate-connection.js';

// OVERRIDE KONFLIK:
// Karena encodeSignedDeviceIdentity ada di dua file (crypto.js & validate-connection.js),
// kita paksa Node.js menggunakan ekspor dari salah satu file (misal: crypto.js).
// Jika setelah ini muncul error serupa untuk fungsi lain, pilih file yang benar di sini.
export { encodeSignedDeviceIdentity } from './crypto.js';
