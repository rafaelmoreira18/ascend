import type { Stats } from 'node:fs';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { forbidden } from '../../common/app-error';
import { sign, verify } from './signing';
import type { ReadOptions, SignedUpload, UploadOptions } from './storage.port';
import { StoragePort, assertStorageKey, stableExpiry } from './storage.port';

/** Route of `LocalStorageController`, as the browser sees it. */
export const LOCAL_STORAGE_PATH = '/api/v1/storage/local';

export interface LocalUploadTicket {
  key: string;
  contentType: string;
  sizeBytes: number;
}

export interface LocalReadTicket {
  key: string;
  contentType: string;
  /** Seconds the URL is still good for: how long the browser may cache the answer. */
  remainingSeconds: number;
}

type Query = Record<string, unknown>;

const text = (query: Query, name: string): string => {
  const value = query[name];
  return typeof value === 'string' ? value : '';
};

/**
 * Objects in a folder. It behaves like the bucket: nothing is readable or writable without a URL that
 * the API signed, the signature covers the method, the key, the type, the size and the expiry, and the
 * URL says nothing a client could change to reach another object.
 */
export class LocalStorage extends StoragePort {
  constructor(
    private readonly root: string,
    private readonly secret: string,
    private readonly now: () => number = Date.now,
  ) {
    super();
  }

  async uploadUrl(key: string, options: UploadOptions): Promise<SignedUpload> {
    assertStorageKey(key);
    const expires = Math.floor(this.now() / 1000) + options.expiresInSeconds;
    const signature = sign(this.secret, ['PUT', key, options.contentType, options.sizeBytes, expires]);
    const query = new URLSearchParams({
      ct: options.contentType,
      len: String(options.sizeBytes),
      exp: String(expires),
      sig: signature,
    });
    return {
      url: `${LOCAL_STORAGE_PATH}/${encode(key)}?${query.toString()}`,
      method: 'PUT',
      // The API refuses any mutation without its CSRF header, and this URL points at the API.
      headers: { 'Content-Type': options.contentType, 'X-Requested-With': 'ascend' },
    };
  }

  async readUrl(key: string, options: ReadOptions): Promise<string> {
    assertStorageKey(key);
    const { expiresAt } = stableExpiry(this.now(), options.expiresInSeconds);
    const signature = sign(this.secret, ['GET', key, options.contentType, expiresAt]);
    const query = new URLSearchParams({ ct: options.contentType, exp: String(expiresAt), sig: signature });
    return `${LOCAL_STORAGE_PATH}/${encode(key)}?${query.toString()}`;
  }

  /** Checks a PUT against its signature. Anything that does not match is simply forbidden. */
  openUpload(token: string, query: Query): LocalUploadTicket {
    const key = decode(token);
    const contentType = text(query, 'ct');
    const sizeBytes = Number(text(query, 'len'));
    const expires = Number(text(query, 'exp'));
    const valid =
      key !== null &&
      Number.isInteger(sizeBytes) &&
      this.alive(expires) &&
      verify(this.secret, ['PUT', key, contentType, sizeBytes, expires], text(query, 'sig'));
    if (!valid || key === null) throw forbidden('The upload URL is not valid or has expired');
    return { key, contentType, sizeBytes };
  }

  openRead(token: string, query: Query): LocalReadTicket {
    const key = decode(token);
    const contentType = text(query, 'ct');
    const expires = Number(text(query, 'exp'));
    const valid =
      key !== null &&
      this.alive(expires) &&
      verify(this.secret, ['GET', key, contentType, expires], text(query, 'sig'));
    if (!valid || key === null) throw forbidden('The URL is not valid or has expired');
    return { key, contentType, remainingSeconds: expires - Math.floor(this.now() / 1000) };
  }

  async stat(key: string): Promise<{ sizeBytes: number } | null> {
    const stats = await this.stats(key);
    return stats ? { sizeBytes: stats.size } : null;
  }

  async readHead(key: string, bytes: number): Promise<Buffer> {
    const handle = await fs.open(this.file(key), 'r');
    try {
      const buffer = Buffer.alloc(bytes);
      const { bytesRead } = await handle.read(buffer, 0, bytes, 0);
      return buffer.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
  }

  /** The whole object as a stream, with its size; null when it is not there. */
  async open(key: string): Promise<{ stream: Readable; sizeBytes: number } | null> {
    const stats = await this.stats(key);
    return stats ? { stream: createReadStream(this.file(key)), sizeBytes: stats.size } : null;
  }

  async put(key: string, body: Buffer): Promise<void> {
    const file = this.file(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    // Written aside and renamed: a reader never sees half an object.
    const partial = `${file}.${process.pid}.${Date.now()}.part`;
    await fs.writeFile(partial, body);
    await fs.rename(partial, file);
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.file(key), { force: true });
  }

  async listFolders(prefix: string): Promise<string[]> {
    const folder = path.join(this.root, ...segments(prefix));
    try {
      const entries = await fs.readdir(folder, { withFileTypes: true });
      return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }

  async deleteFolder(prefix: string): Promise<number> {
    const parts = segments(prefix);
    if (parts.length === 0) throw new Error('Refusing to delete the whole store');
    const folder = path.join(this.root, ...parts);
    let count: number;
    try {
      const entries = await fs.readdir(folder, { withFileTypes: true, recursive: true });
      count = entries.filter((entry) => entry.isFile()).length;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
      throw error;
    }
    await fs.rm(folder, { recursive: true, force: true });
    return count;
  }

  /** Removes the folder itself (the temporary store of a test run). */
  async destroy(): Promise<void> {
    await fs.rm(this.root, { recursive: true, force: true });
  }

  private alive(expires: number): boolean {
    return Number.isInteger(expires) && expires > Math.floor(this.now() / 1000);
  }

  private async stats(key: string): Promise<Stats | null> {
    try {
      const stats = await fs.stat(this.file(key));
      return stats.isFile() ? stats : null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  private file(key: string): string {
    assertStorageKey(key);
    return path.join(this.root, ...key.split('/'));
  }
}

function segments(prefix: string): string[] {
  const trimmed = prefix.replace(/\/+$/, '');
  if (trimmed === '') return [];
  assertStorageKey(trimmed);
  return trimmed.split('/');
}

const encode = (key: string): string => Buffer.from(key).toString('base64url');

function decode(token: string): string | null {
  try {
    const key = Buffer.from(token, 'base64url').toString('utf8');
    assertStorageKey(key);
    return key;
  } catch {
    return null;
  }
}
