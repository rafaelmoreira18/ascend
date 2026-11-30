import { isDefaultGuestName, nameFromEmail } from './account.service';
import { magicLinkMail, magicLinkUrl } from './magic-link.mail';

describe('names', () => {
  it('makes a display name out of an address', () => {
    expect(nameFromEmail('ana.souza@example.com')).toBe('Ana Souza');
    expect(nameFromEmail('rafael@example.com')).toBe('Rafael');
    expect(nameFromEmail('j_doe+news@example.com')).toBe('J Doe News');
    expect(nameFromEmail(`${'x'.repeat(120)}@example.com`)).toHaveLength(80);
  });

  it('knows the names a guest starts with', () => {
    expect(isDefaultGuestName('Guest')).toBe(true);
    expect(isDefaultGuestName('Visitante')).toBe(true);
    expect(isDefaultGuestName('Rafa')).toBe(false);
  });
});

describe('magic link mail', () => {
  const url = magicLinkUrl('https://ascend.example.com', '/auth/link', 'abc-DEF_123');

  it('carries the token in the fragment, which browsers never send to a server', () => {
    expect(url).toBe('https://ascend.example.com/auth/link#token=abc-DEF_123');
    expect(new URL(url).search).toBe('');
  });

  it('is written in the language of the user, in text and HTML', () => {
    const english = magicLinkMail('ana@example.com', url, 'en');
    expect(english).toMatchObject({ to: 'ana@example.com', subject: 'Your Ascend sign-in link' });
    expect(english.text).toContain(url);
    expect(english.text).toContain('15 minutes');
    expect(english.html).toContain(`href="${url}"`);

    const portuguese = magicLinkMail('ana@example.com', url, 'pt-BR');
    expect(portuguese.subject).toBe('Seu link de acesso ao Ascend');
    expect(portuguese.text).toContain('15 minutos');
  });
});
