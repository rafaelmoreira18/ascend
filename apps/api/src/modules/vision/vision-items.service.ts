import { Injectable } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { conflict, notFound, validationFailed } from '../../common/app-error';
import { uuidv7 } from '../../common/ids';
import type { VisionItemDto, VisionItemInputDto, VisionItemPatchDto } from './dto/vision-item.dto';
import { FilesService } from './files.service';
import { MAX_VISION_ITEMS } from './vision.rules';
import type { VisionItemRow } from './vision.sql';
import { VisionSql } from './vision.sql';

/** The vision board: images in an order the user chooses, each optionally standing for a goal. */
@Injectable()
export class VisionItemsService {
  constructor(
    private readonly sql: VisionSql,
    private readonly files: FilesService,
  ) {}

  async list(goalId?: string): Promise<VisionItemDto[]> {
    const rows = await this.sql.items(goalId);
    return Promise.all(rows.map((row) => this.view(row)));
  }

  async create(input: VisionItemInputDto): Promise<VisionItemDto> {
    const [file] = await this.sql.readyFiles([input.fileId]);
    if (!file) {
      throw validationFailed({ fileId: ['notFound'] }, 'fileId does not name a confirmed upload of yours');
    }
    if (await this.sql.itemUsingFile(file.id))
      throw conflict('file_in_use', 'The file is already on the board');
    const board = await this.sql.boardEnd();
    if (board.count >= MAX_VISION_ITEMS) {
      throw conflict('vision_board_full', `A board holds at most ${MAX_VISION_ITEMS} images`);
    }
    const id = uuidv7();
    await this.guardGoal(() =>
      this.sql.insertItem(id, file.id, input.goalId ?? null, input.caption ?? '', board.next),
    );
    return this.get(id);
  }

  async update(id: string, patch: VisionItemPatchDto): Promise<VisionItemDto> {
    const current = await this.sql.item(id);
    if (!current) throw notFound('Vision item');
    const caption = patch.caption ?? current.caption;
    // `undefined` keeps the link, `null` removes it.
    const goalId = patch.goalId === undefined ? current.goal_id : patch.goalId;
    await this.guardGoal(() => this.sql.updateItem(id, caption, goalId));
    return this.get(id);
  }

  /** The item goes with its file: the row cascades from `files`, then the object is removed. */
  async remove(id: string): Promise<void> {
    const current = await this.sql.item(id);
    if (!current) throw notFound('Vision item');
    await this.files.remove(current.file_id);
  }

  async reorder(ids: string[]): Promise<VisionItemDto[]> {
    const existing = await this.sql.itemIds();
    const given = new Set(ids);
    if (existing.length !== ids.length || existing.some((id) => !given.has(id))) {
      throw validationFailed({ ids: ['mismatch'] }, 'ids must list every image of the board exactly once');
    }
    await this.sql.reorder(ids);
    return this.list();
  }

  private async get(id: string): Promise<VisionItemDto> {
    const row = await this.sql.item(id);
    if (!row) throw notFound('Vision item');
    return this.view(row);
  }

  private async view(row: VisionItemRow): Promise<VisionItemDto> {
    return {
      id: row.id,
      caption: row.caption,
      goalId: row.goal_id,
      position: row.position,
      image: await this.files.view({ ...row, id: row.file_id }),
      createdAt: row.created_at.toISOString(),
    };
  }

  /**
   * A goal that does not exist for this user fails the composite foreign key (the id of another user's
   * goal fails the same way). Name the field instead of answering with a bare error.
   */
  private async guardGoal(write: () => Promise<unknown>): Promise<void> {
    try {
      await write();
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23503') {
        throw validationFailed({ goalId: ['notFound'] }, 'goalId does not name one of your goals');
      }
      throw error;
    }
  }
}
