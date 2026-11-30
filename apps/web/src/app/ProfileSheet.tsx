import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { deleteAccount, requestMagicLink, signOut, updateMe } from '@/api/session';
import type { Locale, Me, Theme } from '@/api/types';
import { isEmail } from '@/features/auth/email';
import { errorMessage } from '@/lib/errors';
import { sound } from '@/sound/engine';
import { usePrefs } from '@/stores/prefs';
import { Avatar, Button, Card, Field, Icon, Segmented, Sheet, Switch, toast } from '@/ui';

interface Props {
  open: boolean;
  onClose: () => void;
  me: Me;
}

/** "in 5 hours", "tomorrow": how long a demo account has left. */
function relativeTime(iso: string, locale: string): string {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (Math.abs(minutes) < 90) return format.format(minutes, 'minute');
  return format.format(Math.round(minutes / 60), 'hour');
}

/** Profile and settings: who is signed in, the three preferences, and the ways out. */
export default function ProfileSheet({ open, onClose, me }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const prefs = usePrefs();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState<'signOut' | 'delete' | null>(null);
  const guest = me.kind === 'guest';

  const leave = async (action: 'signOut' | 'delete') => {
    setBusy(action);
    try {
      await (action === 'delete' ? deleteAccount() : signOut());
      onClose();
      await navigate('/', { replace: true });
      if (action === 'delete') toast(t('common:profile.deleted'));
    } catch (error) {
      toast(errorMessage(t, error), { tone: 'danger' });
    } finally {
      setBusy(null);
      setConfirmingDelete(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('common:profile.title')}
      closeLabel={t('common:actions.close')}
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <Avatar name={me.displayName} guest={guest} size={56} />
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-medium text-ink">
              {guest ? t('common:profile.guestName') : me.displayName}
            </p>
            <p className="truncate text-sm text-dim">
              {guest
                ? me.expiresAt
                  ? t('common:profile.guestExpires', { when: relativeTime(me.expiresAt, i18n.language) })
                  : null
                : t('common:profile.memberSince', { email: me.email ?? '' })}
            </p>
          </div>
        </div>

        {guest ? <KeepData /> : null}

        <section aria-labelledby="profile-preferences" className="flex flex-col gap-4">
          <h3 id="profile-preferences" className="eyebrow px-1">
            {t('common:profile.preferences')}
          </h3>
          <div className="flex flex-col gap-1.5">
            <span className="px-1 text-sm font-medium text-dim">{t('common:profile.language')}</span>
            <Segmented<Locale>
              label={t('common:profile.language')}
              value={prefs.locale}
              onChange={(locale) => updateMe({ locale })}
              options={[
                { value: 'en', label: t('common:languages.en') },
                { value: 'pt-BR', label: t('common:languages.pt-BR') },
              ]}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="px-1 text-sm font-medium text-dim">{t('common:profile.theme')}</span>
            <Segmented<Theme>
              label={t('common:profile.theme')}
              value={prefs.theme}
              onChange={(theme) => updateMe({ theme })}
              options={[
                { value: 'system', label: t('common:profile.themeSystem'), icon: 'monitor' },
                { value: 'dark', label: t('common:profile.themeDark'), icon: 'moon' },
                { value: 'light', label: t('common:profile.themeLight'), icon: 'sun' },
              ]}
            />
          </div>
          <div className="glass flex min-h-16 items-center gap-3 rounded-control px-4 py-2">
            <Icon name={prefs.soundEnabled ? 'volume' : 'volume-off'} size={20} className="text-dim" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{t('common:profile.sound')}</p>
              <p className="text-xs text-dim">{t('common:profile.soundHint')}</p>
            </div>
            <Switch
              label={t('common:profile.sound')}
              checked={prefs.soundEnabled}
              onChange={(soundEnabled) => {
                updateMe({ soundEnabled });
                // Turning sound on answers with the sound itself: the toggle is its own preview.
                if (soundEnabled) {
                  sound.setEnabled(true);
                  sound.unlock();
                  sound.play('check');
                }
              }}
            />
          </div>
        </section>

        <section aria-labelledby="profile-account" className="flex flex-col gap-2">
          <h3 id="profile-account" className="eyebrow px-1">
            {t('common:profile.account')}
          </h3>
          {confirmingDelete ? (
            <Card
              className="border-danger/40"
              role="alertdialog"
              aria-labelledby="delete-title"
              aria-describedby="delete-body"
            >
              <p id="delete-title" className="font-medium text-ink">
                {t('common:profile.deleteTitle')}
              </p>
              <p id="delete-body" className="mt-1 text-sm text-dim">
                {t('common:profile.deleteBody')}
              </p>
              <div className="mt-4 flex gap-2">
                <Button variant="ghost" className="flex-1" onClick={() => setConfirmingDelete(false)}>
                  {t('common:actions.cancel')}
                </Button>
                <Button
                  variant="danger"
                  className="flex-1"
                  loading={busy === 'delete'}
                  onClick={() => void leave('delete')}
                >
                  {t('common:profile.deleteConfirm')}
                </Button>
              </div>
            </Card>
          ) : (
            <>
              <Button icon="logout" block loading={busy === 'signOut'} onClick={() => void leave('signOut')}>
                {t('common:profile.signOut')}
              </Button>
              {guest ? (
                <p className="px-1 text-xs text-faint">{t('common:profile.signOutGuestHint')}</p>
              ) : null}
              <Button
                variant="ghost"
                icon="trash"
                block
                className="text-danger hover:text-danger"
                onClick={() => setConfirmingDelete(true)}
              >
                {t('common:profile.deleteAccount')}
              </Button>
            </>
          )}
        </section>
      </div>
    </Sheet>
  );
}

/** A guest becomes a member by proving an e-mail address: the same account, nothing copied. */
function KeepData() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!isEmail(address)) {
      setError(t('common:profile.emailInvalid'));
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

  if (sentTo) {
    return (
      <Card className="flex items-start gap-3 border-accent/30" role="status">
        <Icon name="mail" size={20} className="mt-0.5 text-accent" />
        <div>
          <p className="font-medium text-ink">{t('common:profile.keepSentTitle')}</p>
          <p className="mt-1 text-sm text-dim">{t('common:profile.keepSentBody', { email: sentTo })}</p>
        </div>
      </Card>
    );
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      className="glass flex flex-col gap-3 rounded-card border-accent/30 p-4"
    >
      <div>
        <p className="font-medium text-ink">{t('common:profile.keepTitle')}</p>
        <p className="mt-1 text-sm text-dim">{t('common:profile.keepBody')}</p>
      </div>
      <Field
        className="[&>label]:sr-only"
        label={t('common:profile.keepEmail')}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={t('common:profile.keepPlaceholder')}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={error ?? undefined}
        enterKeyHint="send"
      />
      <Button type="submit" variant="primary" block loading={sending}>
        {t('common:profile.keepSend')}
      </Button>
    </form>
  );
}
