import { Logger } from '@nestjs/common';
import type { AppConfig } from '../../config/app-config';
import type { SesSdk } from './drivers';
import { LogMailer, MemoryMailer, SesMailer, SmtpMailer, createMailer } from './drivers';
import type { MailMessage } from './mailer';

const clients: Array<{ options: Record<string, unknown> }> = [];
const send = jest.fn();

/** Stands where `@aws-sdk/client-sesv2` would be loaded: same two names, no network. */
const loadSdk = jest.fn(() =>
  Promise.resolve({
    SESv2Client: class {
      send = send;
      constructor(readonly options: Record<string, unknown>) {
        clients.push(this);
      }
    },
    SendEmailCommand: class {
      constructor(readonly input: unknown) {}
    },
  } as unknown as SesSdk),
);

const config = (overrides: Partial<AppConfig['mail']> = {}): AppConfig['mail'] => ({
  driver: 'ses',
  from: 'Ascend <no-reply@ascend.example.com>',
  smtpHost: 'localhost',
  smtpPort: 1045,
  smtpUser: null,
  smtpPassword: null,
  sesRegion: 'us-east-1',
  ...overrides,
});

const message: MailMessage = {
  to: 'ana@example.com',
  subject: 'Your sign-in link — Ascend',
  text: 'Open https://ascend.example.com/auth/link#token=abc',
  html: '<a href="https://ascend.example.com/auth/link#token=abc">Sign in</a>',
};

describe('mail drivers', () => {
  beforeEach(() => {
    clients.length = 0;
    loadSdk.mockClear();
    send.mockReset().mockResolvedValue({ MessageId: 'ses-1' });
  });

  describe('ses', () => {
    it('sends one simple message with both bodies, from the configured sender', async () => {
      await new SesMailer(config(), loadSdk).send(message);

      expect(send).toHaveBeenCalledTimes(1);
      expect((send.mock.calls[0] as [{ input: unknown }])[0].input).toEqual({
        FromEmailAddress: 'Ascend <no-reply@ascend.example.com>',
        Destination: { ToAddresses: ['ana@example.com'] },
        Content: {
          Simple: {
            Subject: { Data: message.subject, Charset: 'UTF-8' },
            Body: {
              Text: { Data: message.text, Charset: 'UTF-8' },
              Html: { Data: message.html, Charset: 'UTF-8' },
            },
          },
        },
      });
    });

    it('creates the client once, in the configured region, and only when a message is sent', async () => {
      const mailer = new SesMailer(config({ sesRegion: 'sa-east-1' }), loadSdk);
      expect(loadSdk).not.toHaveBeenCalled();
      expect(clients).toHaveLength(0);
      await mailer.send(message);
      await mailer.send({ ...message, to: 'bia@example.com' });
      expect(clients).toHaveLength(1);
      expect(clients[0]!.options).toEqual({ region: 'sa-east-1' });
      expect(send).toHaveBeenCalledTimes(2);
    });

    it('leaves the region to the SDK (AWS_REGION of the task) when none is configured', async () => {
      await new SesMailer(config({ sesRegion: null }), loadSdk).send(message);
      expect(clients[0]!.options).toEqual({});
    });

    it('lets a failure reach the caller, which answers mail_unavailable', async () => {
      send.mockRejectedValueOnce(
        Object.assign(new Error('Email address is not verified'), { name: 'MessageRejected' }),
      );
      await expect(new SesMailer(config(), loadSdk).send(message)).rejects.toThrow('not verified');
    });
  });

  describe('selection by MAIL_DRIVER', () => {
    it('maps every driver name to its class, the ones the infrastructure passes included', () => {
      expect(createMailer(config({ driver: 'ses' }))).toBeInstanceOf(SesMailer);
      expect(createMailer(config({ driver: 'log' }))).toBeInstanceOf(LogMailer);
      expect(createMailer(config({ driver: 'memory' }))).toBeInstanceOf(MemoryMailer);
      expect(createMailer(config({ driver: 'smtp' }))).toBeInstanceOf(SmtpMailer);
    });

    it('memory keeps what was sent; log prints the text and never throws', async () => {
      const memory = new MemoryMailer();
      await memory.send(message);
      expect(memory.outbox).toEqual([message]);

      const logged = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      await new LogMailer().send(message);
      expect(logged).toHaveBeenCalledWith(expect.stringContaining('ana@example.com'));
      expect(logged).toHaveBeenCalledWith(expect.stringContaining('#token=abc'));
      logged.mockRestore();
    });
  });
});

describe('the real SDK', () => {
  it('exports the two names the driver uses, and builds the command the driver sends', async () => {
    // jest cannot run the driver's dynamic import, so the package is required here: a renamed export
    // or a changed input shape in an upgrade fails this test instead of the first sign-in in production.
    const sdk = jest.requireActual<SesSdk>('@aws-sdk/client-sesv2');
    expect(typeof sdk.SESv2Client).toBe('function');
    const command = new sdk.SendEmailCommand({
      FromEmailAddress: 'Ascend <no-reply@ascend.example.com>',
      Destination: { ToAddresses: ['ana@example.com'] },
      Content: { Simple: { Subject: { Data: 'Hello' }, Body: { Text: { Data: 'Hello' } } } },
    });
    expect(command.input.Destination?.ToAddresses).toEqual(['ana@example.com']);
    await Promise.resolve();
  });
});
