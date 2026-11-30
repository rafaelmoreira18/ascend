import { Injectable } from '@nestjs/common';
import { Db } from '../../database/db.service';
import type { ImageType } from './image-probe';

export interface FileRow {
  id: string;
  storage_key: string;
  content_type: ImageType;
  size_bytes: string;
  status: 'pending' | 'ready';
  width: number | null;
  height: number | null;
}

export interface VisionItemRow {
  id: string;
  caption: string;
  goal_id: string | null;
  position: number;
  created_at: Date;
  file_id: string;
  storage_key: string;
  content_type: ImageType;
  size_bytes: string;
  width: number;
  height: number;
}

const FILE_COLUMNS = 'id, storage_key, content_type, size_bytes, status, width, height';
const ITEM_COLUMNS = `v.id, v.caption, v.goal_id, v.position, v.created_at,
  f.id AS file_id, f.storage_key, f.content_type, f.size_bytes, f.width, f.height`;

/** Every statement of the module. Row level security scopes all of them to the user of the request. */
@Injectable()
export class VisionSql {
  constructor(private readonly db: Db) {}

  insertPendingFile(id: string, storageKey: string, contentType: string, sizeBytes: number): Promise<number> {
    return this.db.execute(
      `INSERT INTO files (id, user_id, storage_key, content_type, size_bytes, status)
       VALUES ($1, app.current_user_id(), $2, $3, $4, 'pending')`,
      [id, storageKey, contentType, sizeBytes],
    );
  }

  insertReadyFiles(
    files: Array<{
      id: string;
      storageKey: string;
      contentType: string;
      sizeBytes: number;
      width: number;
      height: number;
    }>,
  ): Promise<number> {
    return this.db.execute(
      `INSERT INTO files (id, user_id, storage_key, content_type, size_bytes, status, width, height)
       SELECT x.id, app.current_user_id(), x."storageKey", x."contentType", x."sizeBytes", 'ready', x.width, x.height
       FROM jsonb_to_recordset($1::jsonb) AS x(
         id uuid, "storageKey" text, "contentType" text, "sizeBytes" bigint, width int, height int)`,
      [JSON.stringify(files)],
    );
  }

  countPendingFiles(): Promise<number> {
    return this.db
      .one<{ count: number }>(`SELECT count(*)::int AS count FROM files WHERE status = 'pending'`)
      .then((row) => row?.count ?? 0);
  }

  /** Removes the user's slots that were never confirmed in time and returns their keys. */
  deleteStalePending(minutes: number): Promise<Array<{ storage_key: string }>> {
    return this.db.query(
      `DELETE FROM files
       WHERE status = 'pending' AND created_at < now() - make_interval(mins => $1)
       RETURNING storage_key`,
      [minutes],
    );
  }

  fileForUpdate(id: string): Promise<FileRow | undefined> {
    return this.db.one<FileRow>(`SELECT ${FILE_COLUMNS} FROM files WHERE id = $1 FOR UPDATE`, [id]);
  }

  readyFiles(ids: string[]): Promise<FileRow[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.query<FileRow>(
      `SELECT ${FILE_COLUMNS} FROM files WHERE id = ANY($1::uuid[]) AND status = 'ready'`,
      [ids],
    );
  }

  markReady(id: string, sizeBytes: number, width: number, height: number): Promise<number> {
    return this.db.execute(
      `UPDATE files SET status = 'ready', size_bytes = $2, width = $3, height = $4 WHERE id = $1`,
      [id, sizeBytes, width, height],
    );
  }

  deleteFile(id: string): Promise<Array<{ storage_key: string }>> {
    return this.db.query('DELETE FROM files WHERE id = $1 RETURNING storage_key', [id]);
  }

  items(goalId?: string): Promise<VisionItemRow[]> {
    return this.db.query<VisionItemRow>(
      `SELECT ${ITEM_COLUMNS}
       FROM vision_items v
       JOIN files f ON f.id = v.file_id
       WHERE $1::uuid IS NULL OR v.goal_id = $1
       ORDER BY v.position, v.created_at, v.id`,
      [goalId ?? null],
    );
  }

  item(id: string): Promise<VisionItemRow | undefined> {
    return this.db.one<VisionItemRow>(
      `SELECT ${ITEM_COLUMNS} FROM vision_items v JOIN files f ON f.id = v.file_id WHERE v.id = $1`,
      [id],
    );
  }

  /** How many items the board has and the position a new one takes. */
  async boardEnd(): Promise<{ count: number; next: number }> {
    const row = await this.db.one<{ count: number; next: number }>(
      `SELECT count(*)::int AS count, coalesce(max(position) + 1, 0)::int AS next FROM vision_items`,
    );
    return row ?? { count: 0, next: 0 };
  }

  itemUsingFile(fileId: string): Promise<{ id: string } | undefined> {
    return this.db.one('SELECT id FROM vision_items WHERE file_id = $1', [fileId]);
  }

  insertItem(
    id: string,
    fileId: string,
    goalId: string | null,
    caption: string,
    position: number,
  ): Promise<number> {
    return this.db.execute(
      `INSERT INTO vision_items (id, user_id, file_id, goal_id, caption, position)
       VALUES ($1, app.current_user_id(), $2, $3, $4, $5)`,
      [id, fileId, goalId, caption, position],
    );
  }

  insertItems(
    items: Array<{ id: string; fileId: string; goalId: string | null; caption: string; position: number }>,
  ): Promise<number> {
    return this.db.execute(
      `INSERT INTO vision_items (id, user_id, file_id, goal_id, caption, position)
       SELECT x.id, app.current_user_id(), x."fileId", x."goalId", x.caption, x.position
       FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, "fileId" uuid, "goalId" uuid, caption text, position int)`,
      [JSON.stringify(items)],
    );
  }

  updateItem(id: string, caption: string, goalId: string | null): Promise<number> {
    return this.db.execute('UPDATE vision_items SET caption = $2, goal_id = $3 WHERE id = $1', [
      id,
      caption,
      goalId,
    ]);
  }

  itemIds(): Promise<string[]> {
    return this.db
      .query<{ id: string }>('SELECT id FROM vision_items')
      .then((rows) => rows.map((row) => row.id));
  }

  /** Position = index in the list given. */
  reorder(ids: string[]): Promise<number> {
    return this.db.execute(
      `UPDATE vision_items v SET position = o.ordinality - 1
       FROM unnest($1::uuid[]) WITH ORDINALITY AS o(id, ordinality)
       WHERE v.id = o.id AND v.position <> o.ordinality - 1`,
      [ids],
    );
  }

  /** Ids, out of the ones given, that still name an account. The only statement here without a user. */
  existingUsers(ids: string[]): Promise<string[]> {
    return this.db
      .unscoped<{ id: string }>('SELECT id FROM users WHERE id = ANY($1::uuid[])', [ids])
      .then((rows) => rows.map((row) => row.id));
  }
}
