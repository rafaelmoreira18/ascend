import { Injectable, Logger } from '@nestjs/common';
import { AppError, conflict, notFound } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { StoragePort } from '../storage/storage.port';
import type { ImageFileDto, UploadSlotDto, UploadSlotInputDto } from './dto/file.dto';
import { probeImage } from './image-probe';
import {
  MAX_IMAGE_SIDE,
  MAX_PENDING_SLOTS,
  MAX_UPLOAD_BYTES,
  PENDING_TTL_MINUTES,
  PROBE_BYTES,
  READ_URL_SECONDS,
  UPLOAD_URL_SECONDS,
  storageKeyFor,
} from './vision.rules';
import type { FileRow } from './vision.sql';
import { VisionSql } from './vision.sql';

const fileInvalid = (detail: string) => new AppError(422, 'file_invalid', detail);

/**
 * Uploaded files, in two steps. A slot reserves a `pending` row and hands the browser a URL to PUT the
 * bytes straight to the store; confirm looks at what really arrived (it is there, it is the size that
 * was promised, its first bytes are an image of the declared type) and only then marks the file
 * `ready`. Nothing else in the product accepts a file that is not `ready`.
 */
@Injectable()
export class FilesService {
  private readonly logger = new Logger('Files');

  constructor(
    private readonly sql: VisionSql,
    private readonly storage: StoragePort,
  ) {}

  async createSlot(user: AuthContext, input: UploadSlotInputDto): Promise<UploadSlotDto> {
    await this.purgeStalePending();
    if ((await this.sql.countPendingFiles()) >= MAX_PENDING_SLOTS) {
      throw conflict('upload_slots_exhausted', 'Confirm or wait for the uploads already started');
    }
    const fileId = uuidv7();
    const key = storageKeyFor(user.userId, fileId);
    await this.sql.insertPendingFile(fileId, key, input.contentType, input.sizeBytes);
    const upload = await this.storage.uploadUrl(key, {
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      expiresInSeconds: UPLOAD_URL_SECONDS,
    });
    return { fileId, upload, expiresAt: new Date(Date.now() + UPLOAD_URL_SECONDS * 1000).toISOString() };
  }

  /** Confirming twice is harmless: a file that is already ready is simply returned. */
  async confirm(id: string): Promise<ImageFileDto> {
    const file = await this.sql.fileForUpdate(id);
    if (!file) throw notFound('File');
    if (file.status === 'ready') return this.view(file);

    const stored = await this.storage.stat(file.storage_key);
    if (!stored) throw conflict('file_not_uploaded', 'Nothing was uploaded to the slot yet');

    const reject = async (detail: string): Promise<never> => {
      // The row stays pending (this request rolls back) and is purged with the stale slots.
      await this.storage.delete(file.storage_key);
      throw fileInvalid(detail);
    };
    if (stored.sizeBytes > MAX_UPLOAD_BYTES || stored.sizeBytes !== Number(file.size_bytes)) {
      return reject(`The upload has ${stored.sizeBytes} bytes, the slot was for ${file.size_bytes}`);
    }
    const info = probeImage(await this.storage.readHead(file.storage_key, PROBE_BYTES));
    if (!info) return reject('The upload is not a JPEG, PNG or WebP image');
    if (info.contentType !== file.content_type) {
      return reject(`The upload is ${info.contentType}, the slot was for ${file.content_type}`);
    }
    if (info.width > MAX_IMAGE_SIDE || info.height > MAX_IMAGE_SIDE) {
      return reject(`Images may have at most ${MAX_IMAGE_SIDE} pixels on a side`);
    }

    await this.sql.markReady(id, stored.sizeBytes, info.width, info.height);
    return this.view({
      ...file,
      size_bytes: String(stored.sizeBytes),
      width: info.width,
      height: info.height,
    });
  }

  /** Ready files of the user by id, each with a fresh read URL. Other modules show images through this. */
  async describe(ids: string[]): Promise<Map<string, ImageFileDto>> {
    const rows = await this.sql.readyFiles(ids);
    const views = await Promise.all(rows.map((row) => this.view(row)));
    return new Map(views.map((view) => [view.id, view]));
  }

  async view(
    file: Pick<FileRow, 'storage_key' | 'content_type' | 'size_bytes' | 'width' | 'height'> & { id: string },
  ): Promise<ImageFileDto> {
    return {
      id: file.id,
      url: await this.storage.readUrl(file.storage_key, {
        contentType: file.content_type,
        expiresInSeconds: READ_URL_SECONDS,
      }),
      contentType: file.content_type,
      width: file.width ?? 0,
      height: file.height ?? 0,
      sizeBytes: Number(file.size_bytes),
    };
  }

  /** Deletes the row (and with it whatever points at the file) and then the object. */
  async remove(id: string): Promise<boolean> {
    const [removed] = await this.sql.deleteFile(id);
    if (!removed) return false;
    await this.discard(removed.storage_key);
    return true;
  }

  /**
   * Slots older than an hour that were never confirmed: rows and objects. It runs when the user asks for
   * a new slot rather than on a timer, because only the user's own request can see the user's rows.
   */
  async purgeStalePending(): Promise<number> {
    const stale = await this.sql.deleteStalePending(PENDING_TTL_MINUTES);
    await Promise.all(stale.map((row) => this.discard(row.storage_key)));
    return stale.length;
  }

  /** An object that cannot be removed now is left for the sweep; the request must not fail over it. */
  private async discard(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      this.logger.warn(`Could not delete ${key}: ${(error as Error).message}`);
    }
  }
}
