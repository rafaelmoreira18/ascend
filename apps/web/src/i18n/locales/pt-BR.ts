import type { Dictionary } from '@/app/feature';
import { ptBR as common } from '../common.pt-BR';

/**
 * Portuguese (Brazil), whole: the shared dictionary and the `i18n/pt-BR.ts` of every feature, keyed by
 * namespace (the feature's folder, which is its id). The files are gathered by their place instead of
 * being listed, and this module is only ever imported lazily, so the language is one chunk that is
 * fetched when someone uses it.
 */
const files = import.meta.glob<Dictionary>('../../features/*/i18n/pt-BR.ts', {
  eager: true,
  import: 'ptBR',
});

export const namespaces: Record<string, Dictionary> = { common };
for (const [file, dictionary] of Object.entries(files)) {
  const feature = /features\/([^/]+)\//.exec(file)?.[1];
  if (feature) namespaces[feature] = dictionary;
}
