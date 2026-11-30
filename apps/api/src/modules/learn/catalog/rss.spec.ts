import { FeedParseError, limitItems, parseFeed, webUrl } from './rss';

const feed = (items: string, channel = '') => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>The Show</title>
    <description><![CDATA[<p>About <b>everything</b>.</p>]]></description>
    <itunes:image href="https://cdn.example.com/show.jpg"/>
    ${channel}
    ${items}
  </channel>
</rss>`;

const item = (inner: string) => `<item>${inner}</item>`;
const audio = (url = 'https://cdn.example.com/e1.mp3', type = 'audio/mpeg') =>
  `<enclosure url="${url}" length="123" type="${type}"/>`;

describe('parseFeed', () => {
  it('reads the channel and a complete episode', () => {
    const parsed = parseFeed(
      feed(
        item(`
          <title>Episode 1: Sleep</title>
          <guid isPermaLink="false">ep-1</guid>
          <pubDate>Mon, 23 Nov 2026 08:00:00 GMT</pubDate>
          <itunes:duration>1:02:03</itunes:duration>
          <itunes:image href="https://cdn.example.com/e1.jpg"/>
          <description><![CDATA[<p>Why we sleep.</p><p>Notes &amp; links.</p>]]></description>
          ${audio()}
        `),
      ),
      50,
    );
    expect(parsed.title).toBe('The Show');
    expect(parsed.description).toBe('About everything.');
    expect(parsed.artworkUrl).toBe('https://cdn.example.com/show.jpg');
    expect(parsed.episodes).toEqual([
      {
        guid: 'ep-1',
        title: 'Episode 1: Sleep',
        description: 'Why we sleep.\nNotes & links.',
        publishedAt: new Date('2026-11-23T08:00:00Z'),
        durationSeconds: 3723,
        audioUrl: 'https://cdn.example.com/e1.mp3',
        artworkUrl: 'https://cdn.example.com/e1.jpg',
      },
    ]);
  });

  it('lives without a guid, a date, a duration, artwork and a description', () => {
    const [episode] = parseFeed(feed(item(`<title>Bare</title>${audio()}`)), 50).episodes;
    expect(episode).toEqual({
      guid: 'https://cdn.example.com/e1.mp3',
      title: 'Bare',
      description: '',
      publishedAt: null,
      durationSeconds: null,
      audioUrl: 'https://cdn.example.com/e1.mp3',
      artworkUrl: null,
    });
  });

  it('keeps titles and guids that look like numbers as text', () => {
    const [episode] = parseFeed(feed(item(`<title>2024</title><guid>007</guid>${audio()}`)), 50).episodes;
    expect(episode).toMatchObject({ title: '2024', guid: '007' });
  });

  it('decodes entities written outside CDATA and strips the markup they reveal', () => {
    const [episode] = parseFeed(
      feed(
        item(
          `<title>Tom &amp; Jerry &#8211; live</title><description>&lt;p&gt;Hello &lt;a href="https://x.example"&gt;world&lt;/a&gt;&lt;/p&gt;</description>${audio()}`,
        ),
      ),
      50,
    ).episodes;
    expect(episode).toMatchObject({ title: 'Tom & Jerry – live', description: 'Hello world' });
  });

  it('falls back to the iTunes summary and to content:encoded for the description', () => {
    const { episodes } = parseFeed(
      feed(
        item(`<title>A</title><guid>a</guid><itunes:summary>From the summary</itunes:summary>${audio()}`) +
          item(
            `<title>B</title><guid>b</guid><content:encoded><![CDATA[<p>From the content</p>]]></content:encoded>${audio()}`,
          ),
      ),
      50,
    );
    expect(episodes.map((episode) => episode.description)).toEqual(['From the summary', 'From the content']);
  });

  it('skips items that have nothing to play', () => {
    const { episodes } = parseFeed(
      feed(
        item('<title>Text only</title><guid>t</guid>') +
          item(
            `<title>A PDF</title><guid>p</guid>${audio('https://cdn.example.com/notes.pdf', 'application/pdf')}`,
          ) +
          item(`<title>Script</title><guid>s</guid>${audio('javascript:alert(1)')}`) +
          item(`<title>Local file</title><guid>f</guid>${audio('file:///etc/passwd')}`) +
          item(`<guid>untitled</guid>${audio()}`) +
          item(`<title>Good</title><guid>g</guid>${audio('http://cdn.example.com/g.m4a', 'audio/x-m4a')}`),
      ),
      50,
    );
    expect(episodes.map((episode) => episode.title)).toEqual(['Good']);
    expect(episodes[0]?.audioUrl).toBe('http://cdn.example.com/g.m4a');
  });

  it('takes the audio when an item has several enclosures, and accepts one without a type', () => {
    const { episodes } = parseFeed(
      feed(
        item(
          `<title>Two</title><guid>two</guid>${audio('https://cdn.example.com/cover.png', 'image/png')}${audio('https://cdn.example.com/two.mp3')}`,
        ) + item('<title>Untyped</title><guid>u</guid><enclosure url="https://cdn.example.com/u.mp3"/>'),
      ),
      50,
    );
    expect(episodes.map((episode) => episode.audioUrl)).toEqual([
      'https://cdn.example.com/two.mp3',
      'https://cdn.example.com/u.mp3',
    ]);
  });

  it('keeps the first of two items with the same guid', () => {
    const { episodes } = parseFeed(
      feed(
        item(`<title>First</title><guid>same</guid>${audio()}`) +
          item(`<title>Second</title><guid>same</guid>${audio()}`),
      ),
      50,
    );
    expect(episodes.map((episode) => episode.title)).toEqual(['First']);
  });

  it('hashes a guid that is too long to be a key', () => {
    const [episode] = parseFeed(
      feed(item(`<title>Long</title><guid>${'g'.repeat(900)}</guid>${audio()}`)),
      50,
    ).episodes;
    expect(episode?.guid).toMatch(/^[0-9a-f]{64}$/);
  });

  it('ignores a date nobody can read and an image that is not a web address', () => {
    const [episode] = parseFeed(
      feed(
        item(
          `<title>Odd</title><guid>odd</guid><pubDate>yesterday-ish</pubDate><itunes:image href="data:image/png;base64,AAAA"/>${audio()}`,
        ),
      ),
      50,
    ).episodes;
    expect(episode).toMatchObject({ publishedAt: null, artworkUrl: null });
  });

  it('caps the description of an episode', () => {
    const [episode] = parseFeed(
      feed(
        item(
          `<title>Wordy</title><guid>w</guid><description>${'word '.repeat(2000)}</description>${audio()}`,
        ),
      ),
      50,
    ).episodes;
    expect(episode?.description.length).toBeLessThanOrEqual(2000);
    expect(episode?.description.endsWith('…')).toBe(true);
  });

  it('reads only the newest items when asked for fewer than the feed has', () => {
    const items = Array.from({ length: 30 }, (_, index) =>
      item(`<title>Episode ${index}</title><guid>e${index}</guid>${audio()}`),
    ).join('');
    const { episodes } = parseFeed(feed(items), 5);
    expect(episodes.map((episode) => episode.guid)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4']);
  });

  it('reads a download that was cut in the middle of an item', () => {
    const whole = feed(
      item(`<title>One</title><guid>1</guid>${audio()}`) +
        item(`<title>Two</title><guid>2</guid>${audio()}`) +
        item(`<title>Three</title><guid>3</guid><description>Never finis`),
    );
    const cut = whole.slice(0, whole.indexOf('Never finis') + 11);
    expect(parseFeed(cut, 50).episodes.map((episode) => episode.guid)).toEqual(['1', '2']);
  });

  it('falls back to the plain RSS image of the channel', () => {
    const xml = feed('', '<image><url>https://cdn.example.com/rss.png</url><title>x</title></image>').replace(
      '<itunes:image href="https://cdn.example.com/show.jpg"/>',
      '',
    );
    expect(parseFeed(xml, 50).artworkUrl).toBe('https://cdn.example.com/rss.png');
  });

  it('is an empty list for a feed without episodes', () => {
    expect(parseFeed(feed(''), 50).episodes).toEqual([]);
  });

  it('refuses a document that is not a feed', () => {
    expect(() => parseFeed('<html><body>Not found</body></html>', 50)).toThrow(FeedParseError);
    expect(() => parseFeed('{"error":"nope"}', 50)).toThrow(FeedParseError);
    expect(() => parseFeed('', 50)).toThrow(FeedParseError);
    expect(() => parseFeed('<feed xmlns="http://www.w3.org/2005/Atom"><entry/></feed>', 50)).toThrow(
      FeedParseError,
    );
  });

  it('does not expand entities declared in a DOCTYPE', () => {
    const bomb = `<?xml version="1.0"?>
<!DOCTYPE rss [
  <!ENTITY a "aaaaaaaaaa">
  <!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">
  <!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;">
]>
<rss version="2.0"><channel><title>Bomb</title>
<item><title>&c;</title><guid>x</guid><enclosure url="https://cdn.example.com/x.mp3" type="audio/mpeg"/></item>
</channel></rss>`;
    const parsed = parseFeed(bomb, 50);
    expect(parsed.title).toBe('Bomb');
    expect(JSON.stringify(parsed).length).toBeLessThan(600);
  });
});

describe('limitItems', () => {
  const doc = (count: number) =>
    `<rss><channel><title>t</title>${'<item><title>x</title></item>'.repeat(count)}</channel></rss>`;

  it('returns a complete document untouched when it has no more items than the limit', () => {
    expect(limitItems(doc(3), 3)).toBe(doc(3));
    expect(limitItems(doc(3), 10)).toBe(doc(3));
    expect(limitItems(doc(0), 10)).toBe(doc(0));
  });

  it('keeps the first items and closes the document', () => {
    expect(limitItems(doc(5), 2)).toBe(doc(2));
  });

  it('closes a document that ends in a partial item', () => {
    expect(limitItems(`${doc(2).replace('</channel></rss>', '')}<item><title>par`, 10)).toBe(doc(2));
  });
});

describe('webUrl', () => {
  it('accepts absolute http and https addresses only', () => {
    expect(webUrl(' https://cdn.example.com/a b.mp3 ')).toBe('https://cdn.example.com/a%20b.mp3');
    expect(webUrl('http://cdn.example.com/a.mp3')).toBe('http://cdn.example.com/a.mp3');
    expect(webUrl('//cdn.example.com/a.mp3')).toBeNull();
    expect(webUrl('/relative.mp3')).toBeNull();
    expect(webUrl('javascript:alert(1)')).toBeNull();
    expect(webUrl('data:audio/mpeg;base64,AAAA')).toBeNull();
    expect(webUrl('')).toBeNull();
    expect(webUrl(`https://cdn.example.com/${'a'.repeat(3000)}`)).toBeNull();
  });
});
