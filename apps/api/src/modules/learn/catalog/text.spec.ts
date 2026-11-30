import { oneLine, plainText, truncate } from './text';

describe('plainText', () => {
  it('removes tags and keeps the paragraphs', () => {
    expect(plainText('<p>First <b>bold</b> line.</p><p>Second line.</p>', 500)).toBe(
      'First bold line.\nSecond line.',
    );
  });

  it('turns line breaks and list items into lines', () => {
    expect(plainText('Topics:<br/><ul><li>Sleep</li><li>Focus</li></ul>', 500)).toBe(
      'Topics:\n• Sleep\n• Focus',
    );
  });

  it('drops scripts, styles and comments with their content', () => {
    const html = 'Before<script>alert("x")</script><style>p{color:red}</style><!-- note -->After';
    expect(plainText(html, 500)).toBe('BeforeAfter');
  });

  it('decodes named and numeric entities', () => {
    expect(plainText('Caf&eacute; &amp; bar &#8212; &#x201C;quoted&#x201D;&nbsp;now', 500)).toBe(
      'Café & bar — “quoted” now',
    );
  });

  it('keeps escaped markup as text instead of reviving it', () => {
    expect(plainText('Use &lt;script&gt; carefully', 500)).toBe('Use <script> carefully');
  });

  it('leaves an unknown entity alone and drops control characters', () => {
    expect(plainText('A &unknown; B&#0;&#7;C', 500)).toBe('A &unknown; BC');
  });

  it('collapses the whitespace HTML does not care about', () => {
    expect(plainText('  One \t two\n\n\n\n three  ', 500)).toBe('One two\n\nthree');
  });

  it('is empty for nothing', () => {
    expect(plainText(undefined, 10)).toBe('');
    expect(plainText(null, 10)).toBe('');
    expect(plainText('<p></p>', 10)).toBe('');
  });

  it('cuts long text at a word and says so', () => {
    const cut = plainText(`${'word '.repeat(100)}`, 52);
    expect(cut.length).toBeLessThanOrEqual(52);
    expect(cut.endsWith('word…')).toBe(true);
  });
});

describe('truncate and oneLine', () => {
  it('cuts in the middle when there is no word boundary nearby', () => {
    expect(truncate('a'.repeat(30), 10)).toBe(`${'a'.repeat(9)}…`);
    expect(truncate('short', 10)).toBe('short');
  });

  it('makes a title a single line of plain text', () => {
    expect(oneLine(' <i>Episode</i>\n 12:&nbsp;Sleep ', 100)).toBe('Episode 12: Sleep');
  });
});
