/** Limits of uploads and of the board. The web applies the same ones before it asks for a slot. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** The longest side an image may have: a guard against decompression bombs, far above what the web sends. */
export const MAX_IMAGE_SIDE = 8192;
/** How much of an object is read to recognise it. The header of a re-encoded image fits many times over. */
export const PROBE_BYTES = 1024 * 1024;
export const UPLOAD_URL_SECONDS = 10 * 60;
/** Read URLs live between half of this and all of it (see `StoragePort.readUrl`). */
export const READ_URL_SECONDS = 60 * 60;
/** A slot that was never confirmed is dead after this long. */
export const PENDING_TTL_MINUTES = 60;
/** Slots a user may hold unconfirmed at once. */
export const MAX_PENDING_SLOTS = 12;
export const MAX_VISION_ITEMS = 60;
export const MAX_CAPTION_LENGTH = 200;

/** Every object of a user lives under one folder, so the store can be swept by user. */
export const USER_FOLDER_ROOT = 'u/';
export const storageKeyFor = (userId: string, fileId: string): string =>
  `${USER_FOLDER_ROOT}${userId}/${fileId}`;
