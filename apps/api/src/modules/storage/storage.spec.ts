import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AppError } from '../../common/app-error';
import { LocalStorage } from './local.storage';
import { S3Storage } from './s3.storage';
import { loadStorageConfig } from './storage.config';
import { assertStorageKey, stableExpiry } from './storage.port';

const HOUR = 3600;

function parts(url: string): { token: string; query: Record<string, string> } {
  const parsed = new URL(url, 'http://localhost');
  return { token: parsed.pathname.split('/').pop() ?? '', query: Object.fromEntries(parsed.searchParams) };
}

describe('stableExpiry', () => {
  it('gives the same instant for every moment of a window and never less than half the lifetime', () => {
    const start = 1_800_000_000_000;
    const first = stableExpiry(start, HOUR);
    expect(stableExpiry(start + 29 * 60_000, HOUR)).toEqual(first);
    expect(stableExpiry(start + 31 * 60_000, HOUR).expiresAt).toBe(first.expiresAt + HOUR / 2);
    for (const offset of [0, 10, 29, 31, 59]) {
      const now = start + offset * 60_000;
      const remaining = stableExpiry(now, HOUR).expiresAt - now / 1000;
      expect(remaining).toBeGreaterThan(HOUR / 2 - 1);
      expect(remaining).toBeLessThanOrEqual(HOUR);
    }
  });
});

describe('storage keys', () => {
  it('accepts only what the API generates', () => {
    expect(() =>
      assertStorageKey('u/0190a1b2-0000-7000-8000-000000000001/0190a1b2-0000-7000-8000-000000000002'),
    ).not.toThrow();
    for (const key of ['', '/etc/passwd', 'u/../secrets', 'u//x', 'u/x/', 'U/X', 'u/x y', 'u/x.png']) {
      expect(() => assertStorageKey(key)).toThrow();
    }
  });
});

describe('LocalStorage', () => {
  let root: string;
  let now: number;
  let storage: LocalStorage;
  const key = 'u/user-1/file-1';

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ascend-storage-spec-'));
    now = 1_800_000_000_000;
    storage = new LocalStorage(root, 'secret', () => now);
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('signs an upload for one key, type and size, for a while', async () => {
    const upload = await storage.uploadUrl(key, {
      contentType: 'image/png',
      sizeBytes: 10,
      expiresInSeconds: 600,
    });
    expect(upload).toMatchObject({
      method: 'PUT',
      headers: { 'Content-Type': 'image/png', 'X-Requested-With': 'ascend' },
    });
    const { token, query } = parts(upload.url);
    expect(storage.openUpload(token, query)).toEqual({ key, contentType: 'image/png', sizeBytes: 10 });

    const tampered: Array<Record<string, string>> = [
      { ...query, len: '11' },
      { ...query, ct: 'image/jpeg' },
      { ...query, exp: String(Number(query.exp) + 60) },
      { ...query, sig: 'x'.repeat(query.sig!.length) },
      { ...query, sig: '' },
    ];
    for (const changed of tampered) expect(() => storage.openUpload(token, changed)).toThrow(AppError);
    const other = Buffer.from('u/user-2/file-1').toString('base64url');
    expect(() => storage.openUpload(other, query)).toThrow(AppError);
    expect(() => storage.openUpload(Buffer.from('../../etc/passwd').toString('base64url'), query)).toThrow(
      AppError,
    );

    now += 601_000;
    expect(() => storage.openUpload(token, query)).toThrow(AppError);
  });

  it('signs reads with a URL that is stable inside its window and useless for writing', async () => {
    const options = { contentType: 'image/png', expiresInSeconds: HOUR };
    const url = await storage.readUrl(key, options);
    now += 5 * 60_000;
    expect(await storage.readUrl(key, options)).toBe(url);
    const { token, query } = parts(url);
    expect(storage.openRead(token, query)).toMatchObject({ key, contentType: 'image/png' });
    expect(() => storage.openUpload(token, { ...query, len: '10' })).toThrow(AppError);
    now += 2 * HOUR * 1000;
    expect(() => storage.openRead(token, query)).toThrow(AppError);
    expect(await storage.readUrl(key, options)).not.toBe(url);
  });

  it('stores, reads back, lists by folder and deletes', async () => {
    await storage.put(key, Buffer.from('0123456789'));
    await storage.put('u/user-2/file-9', Buffer.from('abc'));
    expect(await storage.stat(key)).toEqual({ sizeBytes: 10 });
    expect((await storage.readHead(key, 4)).toString()).toBe('0123');
    expect((await storage.readHead(key, 100)).toString()).toBe('0123456789');
    expect((await storage.listFolders('u/')).sort()).toEqual(['user-1', 'user-2']);

    await storage.delete(key);
    await storage.delete(key);
    expect(await storage.stat(key)).toBeNull();
    expect(await storage.deleteFolder('u/user-2')).toBe(1);
    expect(await storage.deleteFolder('u/user-2')).toBe(0);
    expect(await storage.stat('u/user-2/file-9')).toBeNull();
    await expect(storage.deleteFolder('')).rejects.toThrow();
    expect(await storage.listFolders('nothing/')).toEqual([]);
  });
});

describe('S3Storage', () => {
  // Presigning is pure computation: no request leaves the process.
  const storage = new S3Storage(
    'ascend-test-uploads',
    { region: 'sa-east-1', credentials: { accessKeyId: 'AKIAEXAMPLE', secretAccessKey: 'secret' } },
    () => 1_800_000_000_000,
  );
  const key = 'u/user-1/file-1';

  it('presigns a PUT whose signature covers the content type and the content length', async () => {
    const upload = await storage.uploadUrl(key, {
      contentType: 'image/webp',
      sizeBytes: 4321,
      expiresInSeconds: 600,
    });
    const url = new URL(upload.url);
    expect(url.hostname).toBe('ascend-test-uploads.s3.sa-east-1.amazonaws.com');
    expect(url.pathname).toBe(`/${key}`);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual(
      expect.arrayContaining(['content-length', 'content-type', 'host']),
    );
    expect(upload).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'image/webp' } });
  });

  it('presigns a GET that is the same string for the whole window', async () => {
    const options = { contentType: 'image/webp', expiresInSeconds: HOUR };
    const url = await storage.readUrl(key, options);
    expect(await storage.readUrl(key, options)).toBe(url);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('response-content-type')).toBe('image/webp');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe(String(HOUR));
    expect(parsed.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('loadStorageConfig', () => {
  it('defaults to the local driver under the repository root', () => {
    const config = loadStorageConfig({ STORAGE_SIGNING_SECRET: 's' });
    expect(config.driver).toBe('local');
    expect(config.localDir).toBe(path.resolve(__dirname, '../../../../..', '.data/uploads'));
  });

  it('requires what each driver needs', () => {
    expect(() => loadStorageConfig({ STORAGE_DRIVER: 's3' })).toThrow('STORAGE_BUCKET');
    expect(() => loadStorageConfig({ STORAGE_DRIVER: 'local' })).toThrow('STORAGE_SIGNING_SECRET');
    expect(() => loadStorageConfig({ STORAGE_DRIVER: 'ftp' })).toThrow('Unknown STORAGE_DRIVER');
    expect(
      loadStorageConfig({ STORAGE_DRIVER: 's3', STORAGE_BUCKET: 'b', AWS_REGION: 'sa-east-1' }),
    ).toMatchObject({
      driver: 's3',
      bucket: 'b',
      region: 'sa-east-1',
      endpoint: null,
    });
  });

  it('keeps the address of an S3-compatible store', () => {
    const config = loadStorageConfig({
      STORAGE_DRIVER: 's3',
      STORAGE_BUCKET: 'uploads',
      AWS_REGION: 'us-east-1',
      AWS_ENDPOINT_URL_S3: 'https://storage.example.test',
    });
    expect(config.endpoint).toBe('https://storage.example.test');
  });
});
