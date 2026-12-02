// src/Utils/index.js

// 1. Ekspor semua dari file yang TIDAK memiliki konflik nama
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
// Tambahkan ini agar generateSignalPubKey bisa diakses oleh libsignal.js
export { generateSignalPubKey } from './crypto.js';

// 2. Ekspor spesifik untuk file yang KONFLIK
// Hapus dua baris di bawah ini jika Anda menggunakan ekspor eksplisit:
// export * from './validate-connection.js';
// export * from './crypto.js';

// GANTI dengan ekspor eksplisit (pilih salah satu file sebagai sumber utama):
export { 
    encodeSignedDeviceIdentity 
    // tambahkan fungsi lain dari file ini yang Anda butuhkan
} from './validate-connection.js'; // <-- GANTI dengan file yang benar

// Jika ada fungsi lain dari crypto.js yang dibutuhkan, ekspor secara eksplisit juga:
// export { fungsiLainDariCrypto } from './crypto.js';
