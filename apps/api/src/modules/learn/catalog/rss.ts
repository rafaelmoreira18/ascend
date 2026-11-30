import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { parseDuration } from './duration';
import { oneLine, plainText } from './text';

export interface FeedEpisode {
  guid: string;
  title: string;
  description: string;
  publishedAt: Date | null;
  durationSeconds: number | null;
  audioUrl: string;
  artworkUrl: string | null;
}

export interface ParsedFeed {
  title: string;
  description: string;
  artworkUrl: string | null;
  episodes: FeedEpisode[];
}

export class FeedParseError extends Error {}

export const MAX_EPISODE_DESCRIPTION = 2000;
export const MAX_SHOW_DESCRIPTION = 1200;
const MAX_TITLE = 300;
const MAX_GUID = 300;
const MAX_URL = 2000;

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  // Values stay strings: a title of "2024" or a guid of "007" must not become a number.
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  isArray: (name) => name === 'item' || name === 'enclosure',
});

/**
 * Keeps the newest `maxItems` episodes of a feed and makes what is left a complete document again.
 * Feeds list the newest episode first and popular shows carry thousands of them (20 MB and more), so
 * the download stops early and the text ends in the middle of an item: everything after the last whole
 * `</item>` is dropped and the two open elements are closed.
 */
export function limitItems(xml: string, maxItems: number): string {
  const close = '</item>';
  let end = -1;
  let seen = 0;
  for (let at = xml.indexOf(close); at !== -1; at = xml.indexOf(close, at + close.length)) {
    seen += 1;
    end = at + close.length;
    if (seen === maxItems) break;
  }
  if (end === -1) return xml;
  const rest = xml.slice(end);
  // Nothing was cut when what follows the last kept item has no further item and closes the document.
  if (!rest.includes('<item') && /<\/rss\s*>\s*$/.test(rest)) return xml;
  return `${xml.slice(0, end)}</channel></rss>`;
}

/** The text of an element, whether it is plain, carries attributes, or appears more than once. */
function text(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return text(value[0]);
  if (value && typeof value === 'object') return text((value as Node)['#text']);
  return '';
}

function attribute(value: unknown, name: string): string {
  const node = Array.isArray(value) ? (value[0] as unknown) : value;
  if (node && typeof node === 'object') return text((node as Node)[`@_${name}`]);
  return '';
}

/** A URL the browser can be handed: absolute http(s), nothing else (no `javascript:`, no `data:`). */
export function webUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > MAX_URL) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function publishedAt(raw: string): Date | null {
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Picks the audio of an item: the first enclosure that is not plainly something else (an image, a PDF). */
function audioOf(item: Node): string | null {
  const enclosures = (item.enclosure as unknown[] | undefined) ?? [];
  for (const enclosure of enclosures) {
    const type = attribute(enclosure, 'type').toLowerCase();
    if (
      type &&
      !type.startsWith('audio/') &&
      !type.startsWith('video/') &&
      type !== 'application/octet-stream'
    ) {
      continue;
    }
    const url = webUrl(attribute(enclosure, 'url'));
    if (url) return url;
  }
  return null;
}

function toEpisode(item: Node): FeedEpisode | null {
  const audioUrl = audioOf(item);
  if (!audioUrl) return null;
  const rawGuid = text(item.guid).trim() || audioUrl;
  // A guid is opaque and occasionally enormous; past the limit its hash identifies the episode as well.
  const guid = rawGuid.length > MAX_GUID ? createHash('sha256').update(rawGuid).digest('hex') : rawGuid;
  const title = oneLine(text(item.title) || text(item['itunes:title']), MAX_TITLE);
  if (!title) return null;
  return {
    guid,
    title,
    description: plainText(
      text(item.description) || text(item['itunes:summary']) || text(item['content:encoded']),
      MAX_EPISODE_DESCRIPTION,
    ),
    publishedAt: publishedAt(text(item.pubDate)),
    durationSeconds: parseDuration(text(item['itunes:duration'])),
    audioUrl,
    artworkUrl: webUrl(attribute(item['itunes:image'], 'href')),
  };
}

/**
 * Reads an RSS 2.0 podcast feed. It is forgiving with what feeds get wrong (missing dates, durations
 * in any format, HTML everywhere, repeated guids, items without audio) and strict with what matters:
 * a document that is not a feed is an error, and nothing that is not an http(s) URL leaves this function.
 */
export function parseFeed(xml: string, maxItems: number): ParsedFeed {
  // A DOCTYPE has no business in a feed and is the vehicle of entity-expansion attacks.
  const source = limitItems(xml.replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>/i, ''), maxItems);
  let document: Node;
  try {
    document = parser.parse(source) as Node;
  } catch (error) {
    throw new FeedParseError(`not XML: ${(error as Error).message}`);
  }
  const channel = (document.rss as Node | undefined)?.channel as Node | undefined;
  if (!channel || typeof channel !== 'object') throw new FeedParseError('not an RSS feed');

  const seen = new Set<string>();
  const episodes: FeedEpisode[] = [];
  for (const item of ((channel.item as Node[] | undefined) ?? []).slice(0, maxItems)) {
    if (!item || typeof item !== 'object') continue;
    const episode = toEpisode(item);
    if (!episode || seen.has(episode.guid)) continue;
    seen.add(episode.guid);
    episodes.push(episode);
  }

  const image = channel.image as Node | undefined;
  return {
    title: oneLine(text(channel.title), MAX_TITLE),
    description: plainText(
      text(channel.description) || text(channel['itunes:summary']),
      MAX_SHOW_DESCRIPTION,
    ),
    artworkUrl: webUrl(attribute(channel['itunes:image'], 'href')) ?? webUrl(text(image?.url)),
    episodes,
  };
}
