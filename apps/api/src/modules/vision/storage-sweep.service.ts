import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { isUuid } from '../../common/ids';
import { StoragePort } from '../storage/storage.port';
import { USER_FOLDER_ROOT } from './vision.rules';
import { VisionSql } from './vision.sql';

/**
 * Objects whose account is gone. Deleting a user (the hourly guest purge, or "delete my account")
 * removes the rows by cascade, but the database cannot reach into the store. Every object lives under
 * `u/<userId>/`, so once an hour the folders whose user no longer exists are removed.
 */
@Injectable()
export class StorageSweepService {
  private readonly logger = new Logger('StorageSweep');

  constructor(
    private readonly storage: StoragePort,
    private readonly sql: VisionSql,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async scheduled(): Promise<void> {
    try {
      const result = await this.sweep();
      if (result.folders)
        this.logger.log(`Removed ${result.objects} objects of ${result.folders} deleted accounts`);
    } catch (error) {
      this.logger.error(`Storage sweep failed: ${(error as Error).message}`);
    }
  }

  async sweep(): Promise<{ folders: number; objects: number }> {
    const folders = (await this.storage.listFolders(USER_FOLDER_ROOT)).filter(isUuid);
    if (folders.length === 0) return { folders: 0, objects: 0 };
    const alive = new Set(await this.sql.existingUsers(folders));
    const orphans = folders.filter((folder) => !alive.has(folder));
    let objects = 0;
    for (const folder of orphans) objects += await this.storage.deleteFolder(`${USER_FOLDER_ROOT}${folder}`);
    return { folders: orphans.length, objects };
  }
}
