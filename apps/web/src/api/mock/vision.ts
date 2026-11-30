import type { ImageFile, UploadSlot, VisionItem } from '@ascend/contracts';
import { sceneFor, sceneUrl } from './art';
import { invalid, noContent, notFound, ok, problem, text, type MockUpload, type Route } from './http';
import { uid, type MockFile, type MockState, type MockVisionItem } from './state';

/**
 * `/files` and `/vision-items`. The upload goes the way it does against the real store: a slot, a PUT
 * of the bytes to the URL of the slot, a confirmation. The bytes stay in the page's memory as an object
 * URL: after a reload an uploaded picture is drawn as one of the generated scenes instead.
 */

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const MAX_BYTES = 5 * 1024 * 1024;
const BOARD_LIMIT = 60;
/** Under `/api/v1`, so the fetch wrapper hands the request to this module like any other. */
const UPLOAD_PATH = '/storage/mock';
/** What an image is taken to measure when the browser cannot decode it here (unit tests). */
const FALLBACK_SIZE = { width: 1200, height: 1500 };

/** Object URLs of what was uploaded since the page loaded, by file id. Never persisted. */
const uploaded = new Map<string, string>();

/** Measures a file body before the (synchronous) handlers see it. */
export async function describeUpload(blob: Blob): Promise<MockUpload> {
  let size = FALLBACK_SIZE;
  try {
    const bitmap = await createImageBitmap(blob);
    size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
  } catch {
    /* Not decodable here: the picture still shows, at a guessed ratio. */
  }
  return { url: URL.createObjectURL(blob), contentType: blob.type, sizeBytes: blob.size, ...size };
}

function toImage(file: MockFile): ImageFile {
  const { ready: _ready, art, ...image } = file;
  return {
    ...image,
    url: uploaded.get(file.id) ?? sceneUrl(art ?? sceneFor(file.id), file.width, file.height),
  };
}

const toItem = (state: MockState, item: MockVisionItem): VisionItem | null => {
  const file = state.files[item.fileId];
  if (!file) return null;
  const { fileId: _fileId, ...row } = item;
  return { ...row, image: toImage(file) };
};

const board = (state: MockState): MockVisionItem[] =>
  [...state.vision].sort((a, b) => a.position - b.position);

const toBoard = (state: MockState, goalId?: string | null): VisionItem[] =>
  board(state)
    .filter((item) => !goalId || item.goalId === goalId)
    .flatMap((item) => toItem(state, item) ?? []);

function forget(state: MockState, fileId: string): void {
  const url = uploaded.get(fileId);
  if (url) URL.revokeObjectURL(url);
  uploaded.delete(fileId);
  delete state.files[fileId];
}

export const visionRoute: Route = ({ state, is, query, input, upload }) => {
  if (is('POST', /^\/files\/upload-slots$/)) {
    const contentType = IMAGE_TYPES.find((type) => type === input.contentType);
    const sizeBytes = Number(input.sizeBytes);
    if (!contentType) return invalid({ contentType: ['isIn'] });
    if (!Number.isInteger(sizeBytes) || sizeBytes < 1) return invalid({ sizeBytes: ['min'] });
    if (sizeBytes > MAX_BYTES) return problem(413, 'payload_too_large');
    const id = uid();
    state.files[id] = { id, contentType, sizeBytes, ...FALLBACK_SIZE, ready: false, art: null };
    const slot: UploadSlot = {
      fileId: id,
      upload: { url: `/api/v1${UPLOAD_PATH}/${id}`, method: 'PUT', headers: { 'Content-Type': contentType } },
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    };
    return ok(slot, 201);
  }

  const put = is('PUT', new RegExp(`^${UPLOAD_PATH}/([^/]+)$`));
  if (put) {
    const file = state.files[put[1] ?? ''];
    if (!file) return notFound();
    if (!upload) return problem(422, 'file_invalid');
    uploaded.set(file.id, upload.url);
    file.width = upload.width;
    file.height = upload.height;
    file.sizeBytes = upload.sizeBytes;
    return ok({});
  }

  const confirm = is('POST', /^\/files\/([^/]+)\/confirm$/);
  if (confirm) {
    const file = state.files[confirm[1] ?? ''];
    if (!file) return notFound();
    if (!file.ready && !uploaded.has(file.id)) return problem(409, 'file_not_uploaded');
    file.ready = true;
    return ok(toImage(file));
  }

  if (is('GET', /^\/vision-items$/)) return ok(toBoard(state, query.get('goalId')));

  if (is('POST', /^\/vision-items$/)) {
    const file = state.files[String(input.fileId)];
    // A confirmed file backs one item at most.
    if (!file?.ready || state.vision.some((item) => item.fileId === file.id))
      return invalid({ fileId: ['notFound'] });
    if (input.goalId != null && !state.goals.some((goal) => goal.id === input.goalId))
      return invalid({ goalId: ['notFound'] });
    if (state.vision.length >= BOARD_LIMIT) return problem(409, 'vision_board_full');
    const item: MockVisionItem = {
      id: uid(),
      fileId: file.id,
      caption: text(input.caption),
      goalId: (input.goalId as string | null | undefined) ?? null,
      position: state.vision.length,
      createdAt: new Date().toISOString(),
    };
    state.vision.push(item);
    return ok(toItem(state, item), 201);
  }

  if (is('PUT', /^\/vision-items\/order$/)) {
    const ids = (Array.isArray(input.ids) ? input.ids : []) as string[];
    const known = new Set(state.vision.map((item) => item.id));
    // Every item exactly once: a partial order would leave the rest nowhere.
    if (ids.length !== known.size || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id)))
      return invalid({ ids: ['mismatch'] });
    for (const item of state.vision) item.position = ids.indexOf(item.id);
    return ok(toBoard(state));
  }

  const one = /^\/vision-items\/([^/]+)$/;
  const patch = is('PATCH', one);
  if (patch) {
    const item = state.vision.find((candidate) => candidate.id === patch[1]);
    if (!item) return notFound();
    if (input.caption !== undefined) item.caption = text(input.caption);
    if (input.goalId !== undefined) {
      if (input.goalId !== null && !state.goals.some((goal) => goal.id === input.goalId))
        return invalid({ goalId: ['notFound'] });
      item.goalId = input.goalId as string | null;
    }
    return ok(toItem(state, item));
  }

  const remove = is('DELETE', one);
  if (remove) {
    const item = state.vision.find((candidate) => candidate.id === remove[1]);
    if (!item) return notFound();
    state.vision = board(state).filter((candidate) => candidate !== item);
    state.vision.forEach((candidate, position) => {
      candidate.position = position;
    });
    forget(state, item.fileId);
    return noContent();
  }

  return null;
};
