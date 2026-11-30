# mail

The port for sending e-mail (`Mailer`) and its drivers, chosen by `MAIL_DRIVER`:

| Driver   | Use                                                                                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `smtp`   | Default. Mailpit in development (inbox at http://localhost:8045); any relay with `SMTP_USER`/`SMTP_PASSWORD`                             |
| `ses`    | Amazon SES API with the credentials of the task role (`SES_REGION` or `AWS_REGION`); the SDK is loaded only when this driver is selected |
| `log`    | Prints the message: sign in locally without a mail server                                                                                |
| `memory` | Keeps messages in `outbox`; the e2e suite reads the magic link from it                                                                   |

Modules depend on the abstract class `Mailer` and never on a driver. The only mail today is the sign-in
link (`auth/magic-link.mail.ts`).
