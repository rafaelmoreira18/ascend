import type { OnModuleDestroy } from '@nestjs/common';
import { Inject, Module } from '@nestjs/common';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AppConfig } from '../../config/app-config';
import { LocalStorageController } from './local-storage.controller';
import { LocalStorage } from './local.storage';
import { S3Storage } from './s3.storage';
import { loadStorageConfig } from './storage.config';
import { StoragePort } from './storage.port';

const BUILT_STORAGE = Symbol('storage:built');

interface Built {
  storage: StoragePort;
  /** The store is a throwaway folder that goes away with the application (test runs). */
  temporary: boolean;
}

function build(app: AppConfig): Built {
  const config = loadStorageConfig();
  if (config.driver === 's3') {
    const client = {
      ...(config.region ? { region: config.region } : {}),
      ...(config.endpoint ? { endpoint: config.endpoint, forcePathStyle: true } : {}),
    };
    return { storage: new S3Storage(config.bucket ?? '', client), temporary: false };
  }
  // A test run writes hundreds of demo images: it gets its own folder, removed when the app closes.
  if (app.env === 'test') {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ascend-storage-'));
    return { storage: new LocalStorage(folder, config.signingSecret || 'test-only'), temporary: true };
  }
  return { storage: new LocalStorage(config.localDir, config.signingSecret), temporary: false };
}

@Module({
  controllers: [LocalStorageController],
  providers: [
    { provide: BUILT_STORAGE, useFactory: build, inject: [AppConfig] },
    { provide: StoragePort, useFactory: (built: Built) => built.storage, inject: [BUILT_STORAGE] },
  ],
  exports: [StoragePort],
})
export class StorageModule implements OnModuleDestroy {
  constructor(@Inject(BUILT_STORAGE) private readonly built: Built) {}

  async onModuleDestroy(): Promise<void> {
    if (this.built.temporary && this.built.storage instanceof LocalStorage)
      await this.built.storage.destroy();
  }
}
