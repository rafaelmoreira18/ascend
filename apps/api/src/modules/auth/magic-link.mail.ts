import type { Locale } from '@ascend/domain';
import type { MailMessage } from '../mail/mailer';

export const MAGIC_LINK_TTL_MINUTES = 15;

const TEXT: Record<
  Locale,
  { subject: string; intro: string; action: string; expiry: string; ignore: string }
> = {
  en: {
    subject: 'Your Ascend sign-in link',
    intro: 'Use the link below to sign in to Ascend.',
    action: 'Sign in to Ascend',
    expiry: `It works once and expires in ${MAGIC_LINK_TTL_MINUTES} minutes.`,
    ignore: 'If you did not ask for it, you can ignore this message.',
  },
  'pt-BR': {
    subject: 'Seu link de acesso ao Ascend',
    intro: 'Use o link abaixo para entrar no Ascend.',
    action: 'Entrar no Ascend',
    expiry: `Ele funciona uma única vez e expira em ${MAGIC_LINK_TTL_MINUTES} minutos.`,
    ignore: 'Se você não pediu este link, pode ignorar esta mensagem.',
  },
};

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"]/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char,
  );

/**
 * The token travels in the URL fragment: browsers never send a fragment to a server, so it stays out of
 * access logs and referrers, and a mail scanner that opens the link cannot spend it (only the POST can).
 */
export function magicLinkUrl(webOrigin: string, path: string, token: string): string {
  return `${webOrigin}${path}#token=${encodeURIComponent(token)}`;
}

export function magicLinkMail(to: string, url: string, locale: Locale): MailMessage {
  const text = TEXT[locale];
  return {
    to,
    subject: text.subject,
    text: `${text.intro}\n\n${url}\n\n${text.expiry}\n${text.ignore}\n`,
    html: [
      `<p>${escapeHtml(text.intro)}</p>`,
      `<p><a href="${escapeHtml(url)}">${escapeHtml(text.action)}</a></p>`,
      `<p>${escapeHtml(text.expiry)}<br>${escapeHtml(text.ignore)}</p>`,
    ].join('\n'),
  };
}
