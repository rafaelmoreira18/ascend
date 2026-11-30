import { useEffect, useState } from 'react';
import { dayOf } from '@ascend/domain';

/**
 * Today's ISO date in the user's time zone. It is re-read when the app comes back to the foreground and
 * once a minute, so a phone left open overnight rolls over to the new day by itself.
 */
export function useCurrentDay(timezone: string): string {
  const [day, setDay] = useState(() => dayOf(new Date(), timezone));
  useEffect(() => {
    const update = () => setDay(dayOf(new Date(), timezone));
    update();
    const interval = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [timezone]);
  return day;
}

export function dayPart(date = new Date()): 'morning' | 'afternoon' | 'evening' {
  const hour = date.getHours();
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}
