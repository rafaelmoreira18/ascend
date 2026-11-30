import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { requestMagicLink } from '@/api/session';
import { errorMessage } from '@/lib/errors';
import { Button, EmptyState, Field, Icon } from '@/ui';
import { AuthLayout } from './AuthLayout';
import { isEmail } from './email';

/** Passwordless sign-in: ask for the address, then say the same thing whether or not it has an account. */
export function SignInScreen() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!isEmail(address)) {
      setError(t('auth:signIn.invalid'));
      return;
    }
    setError(null);
    setSending(true);
    try {
      await requestMagicLink(address);
      setSentTo(address);
    } catch (failure) {
      setError(errorMessage(t, failure));
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthLayout>
      {sentTo ? (
        <div className="flex flex-1 flex-col justify-center">
          <EmptyState
            icon="mail"
            title={t('auth:signIn.sentTitle')}
            action={
              <Button variant="ghost" onClick={() => setSentTo(null)}>
                {t('auth:signIn.useAnother')}
              </Button>
            }
          >
            {t('auth:signIn.sentBody', { email: sentTo })}
          </EmptyState>
        </div>
      ) : (
        <form className="flex flex-1 flex-col" onSubmit={(event) => void submit(event)} noValidate>
          <div className="flex flex-1 flex-col justify-center py-8">
            <h1 className="font-display text-xl font-medium tracking-tight text-ink">
              {t('auth:signIn.title')}
            </h1>
            <p className="mb-8 mt-2 max-w-[36ch] text-dim">{t('auth:signIn.body')}</p>
            <Field
              label={t('auth:signIn.email')}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('auth:signIn.placeholder')}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={error ?? undefined}
              enterKeyHint="send"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Button type="submit" variant="primary" size="lg" block loading={sending}>
              {t('auth:signIn.send')}
            </Button>
            <Link
              to="/"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-control font-medium text-dim hover:bg-glass hover:text-ink"
            >
              <Icon name="chevron-left" size={18} />
              {t('common:actions.back')}
            </Link>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
