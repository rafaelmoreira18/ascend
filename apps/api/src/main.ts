import 'reflect-metadata';
import type { LogLevel } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp, mountSwagger } from './app.setup';
import { AppConfig, loadEnvFile } from './config/app-config';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  // In production `debug` is where the 4xx of clients go (`ProblemFilter`): the access log has them.
  const levels: LogLevel[] =
    process.env.NODE_ENV === 'production'
      ? ['fatal', 'error', 'warn', 'log']
      : ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'];
  const app = await NestFactory.create(AppModule, { logger: levels });
  configureApp(app);
  mountSwagger(app);
  const { port } = app.get(AppConfig);
  await app.listen(port);
  new Logger('Ascend').log(`API on http://localhost:${port}/api/v1 (docs at /api/docs)`);
}

void bootstrap();
