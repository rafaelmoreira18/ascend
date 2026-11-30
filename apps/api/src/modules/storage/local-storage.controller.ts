import { Controller, Get, HttpCode, Param, Put, Query, Req, Res, StreamableFile } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AppError, notFound, validationFailed } from '../../common/app-error';
import { Public } from '../../common/auth-context';
import { LocalStorage } from './local.storage';
import { StoragePort } from './storage.port';

/** Reads the body of an upload, refusing to buffer more than was signed for. */
async function readBody(request: Request, sizeBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let received = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    received += chunk.length;
    if (received > sizeBytes)
      throw new AppError(413, 'payload_too_large', 'The body is larger than the slot');
    chunks.push(chunk);
  }
  if (received !== sizeBytes) {
    throw validationFailed({ body: ['sizeMismatch'] }, `Expected ${sizeBytes} bytes, received ${received}`);
  }
  return Buffer.concat(chunks);
}

/**
 * The local driver's stand-in for the bucket's own endpoint: the two URLs `LocalStorage` signs land
 * here. The routes are public because the signature is the credential, exactly as with a presigned S3
 * URL, and they do not exist at all when another driver is active. They are left out of the OpenAPI
 * document: clients never build these URLs, they receive them.
 */
@ApiExcludeController()
@Public()
@Controller('storage/local')
export class LocalStorageController {
  constructor(private readonly storage: StoragePort) {}

  @Put(':token')
  @HttpCode(204)
  async upload(
    @Param('token') token: string,
    @Query() query: Record<string, unknown>,
    @Req() request: Request,
  ): Promise<void> {
    const storage = this.local();
    const ticket = storage.openUpload(token, query);
    if (request.get('content-type') !== ticket.contentType) {
      throw new AppError(415, 'unsupported_media_type', `The slot was issued for ${ticket.contentType}`);
    }
    await storage.put(ticket.key, await readBody(request, ticket.sizeBytes));
  }

  @Get(':token')
  async read(
    @Param('token') token: string,
    @Query() query: Record<string, unknown>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const storage = this.local();
    const ticket = storage.openRead(token, query);
    const object = await storage.open(ticket.key);
    if (!object) throw notFound('Object');
    response.set({
      // The URL is the same for its whole window, so the browser may keep the bytes that long.
      'Cache-Control': `private, max-age=${Math.max(0, ticket.remainingSeconds)}, immutable`,
      // Uploaded bytes are only ever shown as an image: never let them run as a document.
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Disposition': 'inline',
    });
    return new StreamableFile(object.stream, { type: ticket.contentType, length: object.sizeBytes });
  }

  private local(): LocalStorage {
    if (!(this.storage instanceof LocalStorage)) throw notFound('Route');
    return this.storage;
  }
}
