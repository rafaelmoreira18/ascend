import { fitWithin } from './layout';

/** The longest side of what is uploaded: sharp on a phone held upright at 3x, a fraction of a camera file. */
export const MAX_SIDE = 1600;
const QUALITY = 0.84;
export const UPLOAD_TYPE = 'image/jpeg';
/** The API's cap (5 MB); a re-encoded image is far below it. */
export const MAX_BYTES = 5 * 1024 * 1024;

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
  contentType: typeof UPLOAD_TYPE;
}

/** Thrown when the browser cannot decode what was picked (a video, a corrupt file, an unknown format). */
export class UnreadableImageError extends Error {
  constructor() {
    super('The file could not be read as an image');
    this.name = 'UnreadableImageError';
  }
}

async function decode(
  file: Blob,
): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // `from-image` applies the EXIF rotation, so a portrait photo stays upright after re-encoding.
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
    } catch {
      /* Fall through to the <img> decoder, which knows a few more formats on some browsers. */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      done: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new UnreadableImageError();
  }
}

/**
 * Makes a picked photo small before it leaves the phone: scaled to fit `MAX_SIDE`, re-encoded as JPEG.
 * A 12-megapixel camera file of several megabytes becomes a few hundred kilobytes, the upload works on
 * a weak connection, and metadata such as the GPS position is dropped on the way.
 */
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const decoded = await decode(file);
  try {
    if (decoded.width === 0 || decoded.height === 0) throw new UnreadableImageError();
    const size = fitWithin(decoded.width, decoded.height, MAX_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) throw new UnreadableImageError();
    // JPEG has no transparency: a transparent PNG lands on the app's own background, not on black.
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    context.fillRect(0, 0, size.width, size.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(decoded.source, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, UPLOAD_TYPE, QUALITY));
    if (!blob || blob.type !== UPLOAD_TYPE || blob.size > MAX_BYTES) throw new UnreadableImageError();
    return { blob, width: size.width, height: size.height, contentType: UPLOAD_TYPE };
  } finally {
    decoded.done();
  }
}
