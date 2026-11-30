import { AscentMark, Aurora } from '@/ui';

/** First paint while the session and the first screen load: the mark drawing itself, nothing else. */
export function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-busy="true">
      <Aurora intensity="full" />
      <AscentMark size={96} animate />
    </div>
  );
}
