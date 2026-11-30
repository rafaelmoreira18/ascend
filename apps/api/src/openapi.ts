import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import fs from 'node:fs';
import path from 'node:path';
import { AppModule } from './app.module';
import { buildOpenApi, configureApp } from './app.setup';

/**
 * Writes the OpenAPI document of the application to a file, without a server and without a database:
 * the application is assembled in offline mode, only to be read.
 *
 *   ts-node -T src/openapi.ts <output.json>
 */
async function main(): Promise<void> {
  const output = process.argv[2];
  if (!output) throw new Error('usage: openapi <output.json>');
  process.env.ASCEND_OFFLINE = '1';
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  configureApp(app);
  const document = buildOpenApi(app);
  fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
