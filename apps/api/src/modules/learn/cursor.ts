import { validationFailed } from '../../common/app-error';
import { isUuid } from '../../common/ids';
import type { EpisodeCursor } from './catalog/catalog.sql';

/**
 * The cursor of the episode list is the sort key of the last row the client saw (publication instant
 * and id), so the next page starts right after it whatever was added to the feed in between. It is
 * opaque to the client and checked on the way back in.
 */
export function encodeCursor(publishedAt: Date | null, id: string): string {
  return Buffer.from(JSON.stringify([(publishedAt ?? new Date(0)).toISOString(), id])).toString('base64url');
}

export function decodeCursor(cursor: string): EpisodeCursor {
  try {
    const [publishedAt, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown[];
    if (typeof publishedAt === 'string' && !Number.isNaN(Date.parse(publishedAt)) && isUuid(id)) {
      return { publishedAt: new Date(publishedAt).toISOString(), id };
    }
  } catch {
    /* Not base64 or not JSON: the same answer as a well-formed cursor of the wrong shape. */
  }
  throw validationFailed({ cursor: ['invalid'] }, 'cursor is not one this API issued');
}
