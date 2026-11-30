import { createHash, randomBytes } from 'node:crypto';

/** An opaque 256-bit secret for sessions and magic links. Only its hash is ever stored. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}
