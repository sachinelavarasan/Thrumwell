/**
 * Optional passphrase encryption for backup files: PBKDF2-SHA256 → AES-256-GCM
 * (audited @noble libraries, pure JS — no native crypto needed). The KDF
 * parameters travel in the file, so they can be raised later.
 */
import { gcm } from '@noble/ciphers/aes';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToUtf8, utf8ToBytes } from '@noble/hashes/utils';

export const ENCRYPTED_FORMAT = 'thrumwell-backup-encrypted';
export const KDF_ITERATIONS = 250_000;
export const MIN_PASSPHRASE = 8;

export interface EncryptedBackup {
  format: typeof ENCRYPTED_FORMAT;
  version: 1;
  kdf: { name: 'pbkdf2-sha256'; iterations: number; salt: string };
  cipher: 'aes-256-gcm';
  nonce: string;
  data: string;
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('That passphrase doesn’t open this backup.');
    this.name = 'WrongPassphraseError';
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '=';
    out += i + 2 < bytes.length ? B64[n & 63]! : '=';
  }
  return out;
}

export function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64.indexOf(clean[i]!) << 18) |
      (B64.indexOf(clean[i + 1]!) << 12) |
      ((B64.indexOf(clean[i + 2] ?? 'A') & 63) << 6) |
      (B64.indexOf(clean[i + 3] ?? 'A') & 63);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

const deriveKey = (passphrase: string, salt: Uint8Array, iterations: number) =>
  pbkdf2(sha256, utf8ToBytes(passphrase.normalize('NFKC')), salt, { c: iterations, dkLen: 32 });

export function encryptBackup(
  plaintext: string,
  passphrase: string,
  randomBytes: (n: number) => Uint8Array,
  iterations = KDF_ITERATIONS,
): EncryptedBackup {
  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const data = gcm(deriveKey(passphrase, salt, iterations), nonce).encrypt(utf8ToBytes(plaintext));
  return {
    format: ENCRYPTED_FORMAT,
    version: 1,
    kdf: { name: 'pbkdf2-sha256', iterations, salt: toBase64(salt) },
    cipher: 'aes-256-gcm',
    nonce: toBase64(nonce),
    data: toBase64(data),
  };
}

export function isEncryptedBackup(v: unknown): v is EncryptedBackup {
  return typeof v === 'object' && v !== null && (v as { format?: unknown }).format === ENCRYPTED_FORMAT;
}

export function decryptBackup(env: EncryptedBackup, passphrase: string): string {
  if (env.version !== 1 || env.cipher !== 'aes-256-gcm' || env.kdf?.name !== 'pbkdf2-sha256') {
    throw new Error('This backup uses an unsupported encryption format.');
  }
  const key = deriveKey(passphrase, fromBase64(env.kdf.salt), env.kdf.iterations);
  try {
    return bytesToUtf8(gcm(key, fromBase64(env.nonce)).decrypt(fromBase64(env.data)));
  } catch {
    throw new WrongPassphraseError();
  }
}
