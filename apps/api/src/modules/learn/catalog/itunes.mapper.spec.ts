import { idsFromChart, showsFromResults } from './itunes.mapper';

const result = (overrides: Record<string, unknown> = {}) => ({
  wrapperType: 'track',
  kind: 'podcast',
  collectionId: 1430315931,
  artistName: 'Daily Stoic',
  collectionName: 'The Daily Stoic',
  feedUrl: 'https://feeds.example.com/stoic',
  artworkUrl100: 'https://img.example.com/100.jpg',
  artworkUrl600: 'https://img.example.com/600.jpg',
  genreIds: ['1304', '26', '1321'],
  ...overrides,
});

describe('showsFromResults', () => {
  it('maps a directory result to a show with its topics', () => {
    expect(showsFromResults({ resultCount: 1, results: [result()] })).toEqual([
      {
        itunesId: 1430315931,
        title: 'The Daily Stoic',
        author: 'Daily Stoic',
        feedUrl: 'https://feeds.example.com/stoic',
        artworkUrl: 'https://img.example.com/600.jpg',
        topics: ['business', 'education'],
      },
    ]);
  });

  it('skips what cannot be played or identified, and repeats', () => {
    const shows = showsFromResults({
      results: [
        result({ feedUrl: undefined }),
        result({ collectionId: 2, feedUrl: 'ftp://feeds.example.com/x' }),
        result({ collectionId: 'abc' }),
        result({ collectionId: 3, collectionName: '' }),
        result({ collectionId: 4, kind: 'song' }),
        result({ collectionId: 5 }),
        result({ collectionId: 5, collectionName: 'Again' }),
        null,
        'noise',
      ],
    });
    expect(shows.map((show) => [show.itunesId, show.title])).toEqual([[5, 'The Daily Stoic']]);
  });

  it('survives missing artwork, author and genres', () => {
    const [show] = showsFromResults({
      results: [
        result({
          artworkUrl600: undefined,
          artworkUrl100: undefined,
          artistName: undefined,
          genreIds: undefined,
        }),
      ],
    });
    expect(show).toMatchObject({ artworkUrl: null, author: '', topics: [] });
  });

  it('is empty for an answer of another shape', () => {
    expect(showsFromResults(null)).toEqual([]);
    expect(showsFromResults({ errorMessage: 'Invalid value(s) for key(s): [country]' })).toEqual([]);
    expect(showsFromResults([])).toEqual([]);
  });
});

describe('idsFromChart', () => {
  const entry = (id: unknown) => ({ id: { attributes: { 'im:id': id } } });

  it('reads the ids in chart order, once each', () => {
    expect(idsFromChart({ feed: { entry: [entry('10'), entry('7'), entry('10'), entry('x'), {}] } })).toEqual(
      [10, 7],
    );
  });

  it('accepts a chart with a single entry and one with none', () => {
    expect(idsFromChart({ feed: { entry: entry('42') } })).toEqual([42]);
    expect(idsFromChart({ feed: {} })).toEqual([]);
    expect(idsFromChart(undefined)).toEqual([]);
  });
});
