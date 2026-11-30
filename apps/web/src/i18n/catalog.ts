import { HABIT_TEMPLATE_NAMESPACE, HABIT_TEMPLATE_TEXT } from '@ascend/domain';
import i18n, { LOCALES } from './index';

/** Namespace of the texts that come with the shared catalogs of `@ascend/domain`. */
export const CATALOG_NS = 'catalog';

let registered = false;

/**
 * Adds the template catalog's texts (defined once in the domain package, shared with the API) to i18next.
 * Only the template library reads them, so they are registered when it opens instead of at start-up.
 */
export function registerCatalog(): void {
  if (registered) return;
  registered = true;
  for (const locale of LOCALES) {
    i18n.addResourceBundle(
      locale,
      CATALOG_NS,
      { [HABIT_TEMPLATE_NAMESPACE]: HABIT_TEMPLATE_TEXT[locale] },
      true,
      true,
    );
  }
}
