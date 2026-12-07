import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { isApiError } from '@/api/client';
import { consumeMagicLink } from '@/api/session';
import { errorMessage } from '@/lib/errors';
import { AscentMark, EmptyState, Spinner } from '@/ui';
import { AuthLayout } from './AuthLayout';
import { readToken } from './email';

/**
 * Where a magic link lands. The token is posted (never left in a URL that is requested), the address bar
 * is cleaned at once, and the visitor continues to Today, or learns that the link is spent.
 */
export function MagicLinkScreen() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => readToken(location.hash, location.search));
  const [failure, setFailure] = useState<unknown>(null);

  useEffect(() => {
    if (!token) return;
    // The browser's own path: the router's one leaves out the base the app may be served under.
    window.history.replaceState(window.history.state, '', window.location.pathname);
    let cancelled = false;
    consumeMagicLink(token).then(
      () => {
        if (!cancelled) void navigate('/today', { replace: true });
      },
      (error: unknown) => {
        if (!cancelled) setFailure(error);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token, navigate]);

  const requestNew = (
    <Link
      to="/sign-in"
      className="glass inline-flex min-h-12 items-center rounded-control px-5 font-medium text-ink hover:bg-glass-hover"
    >
      {t('auth:link.requestNew')}
    </Link>
  );

  return (
    <AuthLayout>
      <div className="flex flex-1 flex-col items-center justify-center">
        {!token ? (
          <EmptyState icon="mail" title={t('auth:link.missingTitle')} action={requestNew}>
            {t('auth:link.missingBody')}
          </EmptyState>
        ) : failure ? (
          <EmptyState icon="slip" title={t('auth:link.invalidTitle')} action={requestNew}>
            {isApiError(failure) && failure.code === 'link_invalid'
              ? t('auth:link.invalidBody')
              : errorMessage(t, failure)}
          </EmptyState>
        ) : (
          <div className="flex flex-col items-center gap-6" role="status">
            <AscentMark size={88} animate />
            <p className="flex items-center gap-2 text-dim">
              <Spinner />
              {t('auth:link.verifying')}
            </p>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
