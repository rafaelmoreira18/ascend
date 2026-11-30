/** Joins class names, skipping falsy entries. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  let out = '';
  for (const part of parts) if (part) out += (out ? ' ' : '') + part;
  return out;
}
