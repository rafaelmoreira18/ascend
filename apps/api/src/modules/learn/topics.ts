/**
 * The topics of the Learn tab: a short list that fits a product about getting better at life, each
 * mapped to genres of the Apple Podcasts directory. `chart` is the genre whose top shows are listed
 * when someone browses the topic; `genres` are the ones that make a show belong to it.
 */
export interface Topic {
  key: string;
  /** English name; the web translates by `key`. */
  name: string;
  chart: number;
  genres: readonly number[];
}

export const TOPICS: readonly Topic[] = [
  { key: 'self-improvement', name: 'Self-improvement', chart: 1500, genres: [1500] },
  { key: 'health-fitness', name: 'Health and fitness', chart: 1512, genres: [1512, 1513, 1514, 1515, 1519] },
  { key: 'mental-health', name: 'Mental health', chart: 1517, genres: [1517] },
  { key: 'business', name: 'Business', chart: 1321, genres: [1321, 1410, 1491, 1492] },
  { key: 'entrepreneurship', name: 'Entrepreneurship', chart: 1493, genres: [1493] },
  { key: 'investing', name: 'Investing', chart: 1412, genres: [1412] },
  { key: 'education', name: 'Education', chart: 1304, genres: [1304, 1498, 1499, 1501] },
  { key: 'science', name: 'Science', chart: 1533, genres: [1533, 1535, 1541, 1543] },
  { key: 'technology', name: 'Technology', chart: 1318, genres: [1318] },
  { key: 'relationships', name: 'Relationships', chart: 1544, genres: [1544] },
  { key: 'philosophy', name: 'Philosophy', chart: 1443, genres: [1443] },
  { key: 'spirituality', name: 'Religion and spirituality', chart: 1314, genres: [1314, 1444] },
];

export const TOPIC_KEYS: readonly string[] = TOPICS.map((topic) => topic.key);

export function findTopic(key: string): Topic | undefined {
  return TOPICS.find((topic) => topic.key === key);
}

/** The topics a show belongs to, from the genre ids the directory gives it, in the order of the list. */
export function topicsOfGenres(genreIds: readonly number[]): string[] {
  const ids = new Set(genreIds);
  return TOPICS.filter((topic) => topic.genres.some((genre) => ids.has(genre))).map((topic) => topic.key);
}
