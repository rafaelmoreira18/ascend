/**
 * The curated icon set. Habits, life areas and templates store one of these names; the web draws them
 * from its sprite and falls back to `sparkles` for a name it does not know.
 */
export const ICON_NAMES = [
  'activity',
  'alarm',
  'apple',
  'bed',
  'book',
  'brain',
  'briefcase',
  'calendar',
  'candy-off',
  'check',
  'coins',
  'compass',
  'droplet',
  'dumbbell',
  'feather',
  'flame',
  'footprints',
  'gift',
  'globe',
  'graduation',
  'hand-heart',
  'headphones',
  'heart',
  'home',
  'leaf',
  'lotus',
  'message',
  'moon',
  'mountain',
  'music',
  'palette',
  'pen',
  'phone-off',
  'shield',
  'smile',
  'sparkles',
  'star',
  'sun',
  'sunrise',
  'target',
  'timer',
  'users',
  'utensils',
  'wallet',
  'wine-off',
] as const;

export type IconName = (typeof ICON_NAMES)[number];

export const FALLBACK_ICON: IconName = 'sparkles';

export function isIconName(value: unknown): value is IconName {
  return typeof value === 'string' && (ICON_NAMES as readonly string[]).includes(value);
}
