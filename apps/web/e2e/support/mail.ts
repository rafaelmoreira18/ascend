const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8045';

interface MailpitSearch {
  messages?: Array<{ ID: string }>;
}

interface MailpitMessage {
  Subject: string;
  Text: string;
  HTML: string;
}

/**
 * The sign-in link of the latest message sent to an address, read from Mailpit's HTTP API the way a
 * person would read it from their inbox. Waits for delivery: SMTP is asynchronous.
 */
export async function signInLinkFor(email: string, origin: string): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const search = (await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    ).json()) as MailpitSearch;
    const id = search.messages?.[0]?.ID;
    if (id) {
      const message = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as MailpitMessage;
      const link = /https?:\/\/[^\s"<>]+\/auth\/link#token=[\w-]+/.exec(
        `${message.Text} ${message.HTML}`,
      )?.[0];
      if (link) {
        if (!link.startsWith(origin)) throw new Error(`The link points to ${link}, not to ${origin}`);
        return link;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(
    `No sign-in link for ${email} reached Mailpit at ${MAILPIT} (is \`npm run db:up\` running?)`,
  );
}
