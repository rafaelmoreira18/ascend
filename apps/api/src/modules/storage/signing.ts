import { createHmac, timingSafeEqual } from 'node:crypto';

/** HMAC-SHA256 over the parts, one per line: what a signed local URL vouches for. */
export function sign(secret: string, parts: ReadonlyArray<string | number>): string {
  return createHmac('sha256', secret).update(parts.join('\n')).digest('base64url');
}

export function verify(secret: string, parts: ReadonlyArray<string | number>, signature: string): boolean {
  const expected = Buffer.from(sign(secret, parts));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
