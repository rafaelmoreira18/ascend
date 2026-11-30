/** Entities that show up in feed text after the XML layer has been decoded (HTML inside CDATA). */
const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  trade: '™',
  bull: '•',
  middot: '·',
  eacute: 'é',
  aacute: 'á',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  agrave: 'à',
  atilde: 'ã',
  otilde: 'õ',
  acirc: 'â',
  ecirc: 'ê',
  ocirc: 'ô',
  ccedil: 'ç',
  ntilde: 'ñ',
  uuml: 'ü',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      // Control characters and anything outside Unicode are dropped rather than rendered.
      if (!Number.isInteger(code) || code > 0x10ffff || (code < 0x20 && code !== 0x0a)) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    }
    return NAMED[body.toLowerCase()] ?? whole;
  });
}

/**
 * Show notes arrive as HTML. The app shows them as plain text, so the markup is removed here, once,
 * when the feed is read: scripts and styles go with their content, block tags become line breaks,
 * entities are decoded after the tags are gone (so `&lt;b&gt;` stays the text it was meant to be).
 */
export function plainText(html: string | undefined | null, maxLength: number): string {
  if (!html) return '';
  const text = decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr|ul|ol|blockquote)\s*>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '• ')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/\r/g, '')
    .replace(/[ \t\f\v\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return truncate(text, maxLength);
}

/** Cuts at a word when there is one near the limit, and says so with an ellipsis. */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > maxLength * 0.8 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** One line of text: titles and names. */
export function oneLine(value: string | undefined | null, maxLength: number): string {
  return truncate(plainText(value, maxLength * 4).replace(/\s+/g, ' '), maxLength);
}
