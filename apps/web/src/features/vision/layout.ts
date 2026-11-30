/** The largest size with the same proportions that fits in a square of `maxSide`. Never enlarges. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide || longest === 0) return { width, height };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

interface Sized {
  image: { width: number; height: number };
}

/**
 * Masonry: each item, in board order, goes to the column that is shortest so far. Reading the columns
 * left to right, top to bottom, stays close to the order of the board, which CSS columns would not do.
 */
export function distribute<T extends Sized>(items: readonly T[], columns: number): T[][] {
  const result: T[][] = Array.from({ length: columns }, () => []);
  const heights = new Array<number>(columns).fill(0);
  for (const item of items) {
    let shortest = 0;
    for (let column = 1; column < columns; column += 1) {
      // A hair of tolerance keeps two equal columns filling left to right.
      if (heights[column]! < heights[shortest]! - 0.001) shortest = column;
    }
    result[shortest]!.push(item);
    // Columns have the same width, so the height an item adds is its aspect ratio.
    heights[shortest]! += item.image.width > 0 ? item.image.height / item.image.width : 1;
  }
  return result;
}

/** The list with the element at `from` moved to `to`; out-of-range moves return the list as it is. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}
