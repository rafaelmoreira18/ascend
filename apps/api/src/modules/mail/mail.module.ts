import { Module } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { createMailer } from './drivers';
import { Mailer } from './mailer';

@Module({
  providers: [
    { provide: Mailer, useFactory: (config: AppConfig) => createMailer(config.mail), inject: [AppConfig] },
  ],
  exports: [Mailer],
})
export class MailModule {}
