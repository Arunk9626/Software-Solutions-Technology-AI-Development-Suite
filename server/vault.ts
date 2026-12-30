import crypto from 'crypto';
import type { LanguageId } from '../src/shared/types.ts';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const ENVELOPE_PREFIX = '@SST_ENC:v1:';

// Read vault secret from server env or fall back to an in-memory CSPRNG key (never hardcoded)
let ephemeralKey: Buffer | null = null;
function getVaultKey(): Buffer {
  const configured = process.env.SST_VAULT_KEY;
  if (configured && configured.trim().length > 0) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (!ephemeralKey) {
    ephemeralKey = crypto.randomBytes(32);
  }
  return ephemeralKey;
}

export function isPersistentVaultConfigured(): boolean {
  return Boolean(process.env.SST_VAULT_KEY && process.env.SST_VAULT_KEY.trim().length > 0);
}

export function encryptText(plaintext: string): string {
  const key = getVaultKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENVELOPE_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('base64')}`;
}

export function decryptText(envelope: string): string {
  const trimmed = envelope.trim();
  if (!trimmed.startsWith(ENVELOPE_PREFIX)) {
    throw new Error('Selected block is not a valid SST encrypted segment.');
  }
  const body = trimmed.slice(ENVELOPE_PREFIX.length);
  const parts = body.split(':');
  if (parts.length !== 3) {
    throw new Error('Corrupted encrypted envelope format.');
  }
  const [ivHex, tagHex, dataB64] = parts;
  const key = getVaultKey();
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const ciphertext = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  try {
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    throw new Error('Unable to decrypt block. Verify SST_VAULT_KEY matches the key used to encrypt it.');
  }
}

export function wrapAsEncryptedComment(envelope: string, language: LanguageId): string {
  switch (language) {
    case 'python':
    case 'cmake':
      return `# ${envelope}`;
    case 'sql':
      return `-- ${envelope}`;
    case 'html':
      return `<!-- ${envelope} -->`;
    case 'json':
    case 'text':
      return envelope;
    default:
      return `/* ${envelope} */`;
  }
}

// Matches encrypted envelopes wrapped in optional single/multi-line comment markers
const ENCRYPTED_BLOCK_REGEX =
  /(?:\/\*\s*(@SST_ENC:v1:[0-9a-f]+:[0-9a-f]+:[A-Za-z0-9+/=]+)\s*\*\/|<!--\s*(@SST_ENC:v1:[0-9a-f]+:[0-9a-f]+:[A-Za-z0-9+/=]+)\s*-->|#\s*(@SST_ENC:v1:[0-9a-f]+:[0-9a-f]+:[A-Za-z0-9+/=]+)|--\s*(@SST_ENC:v1:[0-9a-f]+:[0-9a-f]+:[A-Za-z0-9+/=]+)|(@SST_ENC:v1:[0-9a-f]+:[0-9a-f]+:[A-Za-z0-9+/=]+))/g;

export function countEncryptedBlocks(code: string): number {
  const matches = code.match(ENCRYPTED_BLOCK_REGEX);
  return matches ? matches.length : 0;
}

export function decryptAllBlocksInCode(code: string): { code: string; decryptedCount: number } {
  let count = 0;
  const next = code.replace(ENCRYPTED_BLOCK_REGEX, (_full, g1, g2, g3, g4, g5) => {
    const env = g1 || g2 || g3 || g4 || g5;
    count += 1;
    return decryptText(env);
  });
  return { code: next, decryptedCount: count };
}
