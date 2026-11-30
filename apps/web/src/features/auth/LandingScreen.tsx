import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { startDemo } from '@/api/session';
import { errorMessage } from '@/lib/errors';
import { AscentMark, Button, Icon, toast, type IconName } from '@/ui';
import { AuthLayout } from './AuthLayout';

const proofs: ReadonlyArray<{ key: 'kinds' | 'offline' | 'private'; icon: IconName }> = [
  { key: 'kinds', icon: 'repeat' },
  { key: 'offline', icon: 'offline' },
  { key: 'private', icon: 'shield' },
];

/** The front door: the mark, one line of promise and the demo one tap away. No images, nothing heavy. */
export function LandingScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  const tryDemo = async () => {
    setStarting(true);
    try {
      await startDemo();
      await navigate('/today');
    } catch (error) {
      toast(errorMessage(t, error), { tone: 'danger' });
      setStarting(false);
    }
  };

  return (
    <AuthLayout>
      <section className="flex flex-1 flex-col justify-center py-8">
        <div className="relative mb-9 flex size-28 items-center justify-center self-start">
          <span
            className="absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--accent-3)_26%,transparent),transparent)]"
            aria-hidden="true"
          />
          <AscentMark size={112} animate title={t('common:app.name')} />
        </div>
        <h1 className="max-w-[12ch] font-display text-2xl font-medium tracking-tight text-ink">
          {t('auth:landing.promise')}
        </h1>
        <p className="mt-4 max-w-[34ch] text-base text-dim">{t('auth:landing.sub')}</p>
      </section>

      <section className="flex flex-col gap-2">
        <Button
          variant="primary"
          size="lg"
          block
          loading={starting}
          iconRight="arrow-right"
          onClick={() => void tryDemo()}
        >
          {t('auth:landing.tryDemo')}
        </Button>
        <Link
          to="/sign-in"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-control font-medium text-dim transition-colors duration-180 hover:bg-glass hover:text-ink"
        >
          <Icon name="mail" size={18} />
          {t('auth:landing.signIn')}
        </Link>
        <p className="mt-1 text-center text-xs text-faint">{t('auth:landing.demoNote')}</p>
      </section>

      <ul className="mt-8 grid gap-px overflow-hidden rounded-card border border-line bg-hairline">
        {proofs.map((proof) => (
          <li key={proof.key} className="flex items-center gap-3 bg-glass px-4 py-3">
            <Icon name={proof.icon} size={20} className="text-accent" />
            <p className="min-w-0 text-sm text-dim">
              <span className="font-medium text-ink">{t(`auth:landing.proofs.${proof.key}.title`)}</span>{' '}
              {t(`auth:landing.proofs.${proof.key}.body`)}
            </p>
          </li>
        ))}
      </ul>
    </AuthLayout>
  );
}
