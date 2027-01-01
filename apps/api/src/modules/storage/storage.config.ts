import path from 'node:path';

export type StorageDriver = 'local' | 's3';

export interface StorageConfig {
  driver: StorageDriver;
  /** Absolute folder of the local driver. */
  localDir: string;
  /** Signs the local driver's URLs (HMAC-SHA256). */
  signingSecret: string;
  bucket: string | null;
  region: string | null;
  /**
   * An S3-compatible store other than AWS (Neon Object Storage, MinIO). The SDK reads the address itself
   * from `AWS_ENDPOINT_URL_S3`; such stores want path-style addressing, so the bucket goes in the path.
   */
  endpoint: string | null;
}

const REPOSITORY_ROOT = path.resolve(__dirname, '../../../../..');

/**
 * The storage settings of `.env.example`: `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR`, `STORAGE_BUCKET`,
 * `STORAGE_SIGNING_SECRET`, and `AWS_ENDPOINT_URL_S3` for a store other than AWS. A relative local folder is resolved from the repository root, so the API,
 * the tests and a script all mean the same place whatever their working directory is.
 */
export function loadStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig {
  const driver = env.STORAGE_DRIVER ?? 'local';
  if (driver !== 'local' && driver !== 's3') throw new Error(`Unknown STORAGE_DRIVER: ${driver}`);
  const offline = env.ASCEND_OFFLINE === '1';
  const bucket = env.STORAGE_BUCKET || null;
  if (driver === 's3' && !bucket && !offline)
    throw new Error('STORAGE_BUCKET is required with the s3 driver');
  const signingSecret = env.STORAGE_SIGNING_SECRET ?? '';
  if (driver === 'local' && !signingSecret && !offline) {
    throw new Error('STORAGE_SIGNING_SECRET is required with the local driver');
  }
  return {
    driver,
    localDir: path.resolve(REPOSITORY_ROOT, env.STORAGE_LOCAL_DIR || '.data/uploads'),
    signingSecret,
    bucket,
    region: env.AWS_REGION || env.AWS_DEFAULT_REGION || null,
    endpoint: env.AWS_ENDPOINT_URL_S3 || env.AWS_ENDPOINT_URL || null,
  };
}
