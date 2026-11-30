import type { Feature } from '@/app/feature';
import { en } from './i18n/en';

export const VISION_PATH = '/vision';

export const vision: Feature = {
  id: 'vision',
  dictionaries: { en },
  routes: [
    {
      path: VISION_PATH.slice(1),
      handle: { titleKey: 'vision:title' },
      lazy: async () => ({ Component: (await import('./VisionScreen')).VisionScreen }),
    },
  ],
};
