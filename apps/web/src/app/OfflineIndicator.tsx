import { useTranslation } from 'react-i18next';
import { useConnectivity } from '@/offline/connectivity';
import { Icon, Spinner, toast } from '@/ui';

/**
 * Visible whenever something is not on the server yet: offline (with the number of changes waiting), or
 * online with the queue still being sent. It says so in words, not only with an icon.
 */
export function OfflineIndicator() {
  const { t } = useTranslation();
  const online = useConnectivity((state) => state.online);
  const pending = useConnectivity((state) => state.pending);

  if (online && pending === 0) return <span role="status" className="sr-only" />;

  if (online) {
    return (
      <span
        role="status"
        className="glass inline-flex h-9 items-center gap-2 rounded-full px-3 text-xs font-medium text-dim"
      >
        <Spinner size={14} />
        {t('common:offline.syncing')}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => toast(t('common:offline.hint'), { duration: 5000 })}
      className="inline-flex h-9 items-center gap-2 rounded-full border border-xp/40 bg-xp/10 px-3 text-xs font-medium text-xp"
    >
      <Icon name="offline" size={16} />
      <span role="status">
        {pending > 0 ? t('common:offline.pending', { count: pending }) : t('common:offline.offline')}
      </span>
    </button>
  );
}
