export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** The port every mail driver implements. Injected by this class, so it is abstract rather than an interface. */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}
