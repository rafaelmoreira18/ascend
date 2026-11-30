import type { S3ClientConfig } from '@aws-sdk/client-s3';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { ReadOptions, SignedUpload, UploadOptions } from './storage.port';
import { StoragePort, assertStorageKey, stableExpiry } from './storage.port';

const isMissing = (error: unknown): boolean => {
  const failure = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    failure.name === 'NotFound' || failure.name === 'NoSuchKey' || failure.$metadata?.httpStatusCode === 404
  );
};

/**
 * A private bucket. The browser uploads with a presigned PUT whose signature covers the content type
 * and the content length, and reads with presigned GETs. The task role needs PutObject, GetObject and
 * DeleteObject on the objects, and ListBucket on the bucket for the orphan sweep.
 */
export class S3Storage extends StoragePort {
  private readonly client: S3Client;

  constructor(
    private readonly bucket: string,
    config: S3ClientConfig = {},
    private readonly now: () => number = Date.now,
  ) {
    super();
    this.client = new S3Client(config);
  }

  async uploadUrl(key: string, options: UploadOptions): Promise<SignedUpload> {
    assertStorageKey(key);
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: options.contentType,
      ContentLength: options.sizeBytes,
    });
    const url = await getSignedUrl(this.client, command, {
      expiresIn: options.expiresInSeconds,
      // Signed as headers, not hoisted into the query: S3 then refuses another type or another size.
      signableHeaders: new Set(['content-type', 'content-length']),
      unhoistableHeaders: new Set(['content-type', 'content-length']),
    });
    // The browser sets Content-Length by itself from the body.
    return { url, method: 'PUT', headers: { 'Content-Type': options.contentType } };
  }

  async readUrl(key: string, options: ReadOptions): Promise<string> {
    assertStorageKey(key);
    const { windowStart, expiresAt } = stableExpiry(this.now(), options.expiresInSeconds);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentType: options.contentType,
      ResponseCacheControl: `private, max-age=${Math.floor(options.expiresInSeconds / 2)}, immutable`,
    });
    // Signing as of the start of the window makes every URL of the window the same string.
    return getSignedUrl(this.client, command, {
      signingDate: new Date(windowStart * 1000),
      expiresIn: expiresAt - windowStart,
    });
  }

  async stat(key: string): Promise<{ sizeBytes: number } | null> {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { sizeBytes: head.ContentLength ?? 0 };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async readHead(key: string, bytes: number): Promise<Buffer> {
    const object = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }),
    );
    return object.Body ? Buffer.from(await object.Body.transformToByteArray()) : Buffer.alloc(0);
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    assertStorageKey(key);
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async listFolders(prefix: string): Promise<string[]> {
    const folders: string[] = [];
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          Delimiter: '/',
          ContinuationToken: token,
        }),
      );
      for (const entry of page.CommonPrefixes ?? []) {
        if (entry.Prefix) folders.push(entry.Prefix.slice(prefix.length).replace(/\/$/, ''));
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return folders;
  }

  async deleteFolder(prefix: string): Promise<number> {
    if (!prefix.replace(/\/+$/, '')) throw new Error('Refusing to delete the whole store');
    const folder = prefix.endsWith('/') ? prefix : `${prefix}/`;
    let count = 0;
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: folder, ContinuationToken: token }),
      );
      const keys = (page.Contents ?? []).flatMap((object) => (object.Key ? [{ Key: object.Key }] : []));
      if (keys.length > 0) {
        await this.client.send(
          new DeleteObjectsCommand({ Bucket: this.bucket, Delete: { Objects: keys, Quiet: true } }),
        );
        count += keys.length;
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return count;
  }
}
