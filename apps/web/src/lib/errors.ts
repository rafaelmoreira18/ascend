import type { TFunction } from 'i18next';
import { isApiError } from '@/api/client';

/** The message for a failed call, translated by its stable `code` (docs/04-api.md). */
export function errorMessage(t: TFunction, error: unknown): string {
  const code = isApiError(error) ? error.code : 'unknown';
  return t(`common:errors.${code}`, { defaultValue: t('common:errors.unknown') });
}
