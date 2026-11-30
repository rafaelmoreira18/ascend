import { useTranslation } from 'react-i18next';
import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { isApiError } from '@/api/client';
import { Aurora, Button, EmptyState } from '@/ui';

function HomeLink() {
  const { t } = useTranslation();
  return (
    <Link
      to="/today"
      className="inline-flex min-h-11 items-center rounded-control px-4 text-sm font-medium text-dim hover:bg-glass hover:text-ink"
    >
      {t('common:routeError.home')}
    </Link>
  );
}

/**
 * Error boundary of the routes. It tells apart the three things that actually happen: the device is
 * offline and this screen was never cached, the address does not exist, or something broke.
 */
export function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const offline =
    (isApiError(error) && error.network) || (typeof navigator !== 'undefined' && !navigator.onLine);

  if (notFound) return <NotFound />;
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center" role="alert">
      <Aurora />
      <EmptyState
        icon={offline ? 'offline' : 'info'}
        title={offline ? t('common:routeError.offlineTitle') : t('common:routeError.title')}
        action={
          <div className="flex flex-col items-center gap-1">
            {/* A full reload also picks up a new deployment, the usual cause of a chunk that fails to load. */}
            <Button variant="glass" icon="restore" onClick={() => window.location.reload()}>
              {t('common:actions.retry')}
            </Button>
            <HomeLink />
          </div>
        }
      >
        {offline ? t('common:routeError.offlineBody') : t('common:routeError.body')}
      </EmptyState>
    </div>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center">
      <Aurora />
      <EmptyState icon="compass" title={t('common:routeError.notFoundTitle')} action={<HomeLink />}>
        {t('common:routeError.notFoundBody')}
      </EmptyState>
    </div>
  );
}
