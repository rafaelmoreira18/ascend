import { Logger } from '@nestjs/common';
import type { Transporter } from 'nodemailer';
import { createTransport } from 'nodemailer';
import type { AppConfig } from '../../config/app-config';
import type { MailMessage } from './mailer';
import { Mailer } from './mailer';

/** SMTP: Mailpit in development (http://localhost:8045 shows the messages), any relay elsewhere. */
export class SmtpMailer extends Mailer {
  private readonly transport: Transporter;

  constructor(private readonly config: AppConfig['mail']) {
    super();
    this.transport = createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPassword ?? '' } : undefined,
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.config.from, ...message });
  }
}

/** The two names the SES driver uses from the SDK. */
export type SesSdk = Pick<typeof import('@aws-sdk/client-sesv2'), 'SESv2Client' | 'SendEmailCommand'>;

/** Amazon SES through its API, with the credentials of the task role. Loaded only when it is the driver. */
export class SesMailer extends Mailer {
  private client: import('@aws-sdk/client-sesv2').SESv2Client | undefined;

  constructor(
    private readonly config: AppConfig['mail'],
    /** How the SDK is obtained; a test passes its own so no request leaves the machine. */
    private readonly loadSdk: () => Promise<SesSdk> = () => import('@aws-sdk/client-sesv2'),
  ) {
    super();
  }

  async send(message: MailMessage): Promise<void> {
    const { SESv2Client, SendEmailCommand } = await this.loadSdk();
    this.client ??= new SESv2Client(this.config.sesRegion ? { region: this.config.sesRegion } : {});
    await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: this.config.from,
        Destination: { ToAddresses: [message.to] },
        Content: {
          Simple: {
            Subject: { Data: message.subject, Charset: 'UTF-8' },
            Body: {
              Text: { Data: message.text, Charset: 'UTF-8' },
              Html: { Data: message.html, Charset: 'UTF-8' },
            },
          },
        },
      }),
    );
  }
}

/** Keeps the messages in memory. The e2e suite reads the magic link from `outbox`. */
export class MemoryMailer extends Mailer {
  readonly outbox: MailMessage[] = [];

  send(message: MailMessage): Promise<void> {
    this.outbox.push(message);
    return Promise.resolve();
  }
}

/** Prints the message instead of sending it: a way to sign in locally without a mail server. */
export class LogMailer extends Mailer {
  private readonly logger = new Logger('Mail');

  send(message: MailMessage): Promise<void> {
    this.logger.log(`To ${message.to}: ${message.subject}\n${message.text}`);
    return Promise.resolve();
  }
}

export function createMailer(config: AppConfig['mail']): Mailer {
  switch (config.driver) {
    case 'ses':
      return new SesMailer(config);
    case 'memory':
      return new MemoryMailer();
    case 'log':
      return new LogMailer();
    default:
      return new SmtpMailer(config);
  }
}
