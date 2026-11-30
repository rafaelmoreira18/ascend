import type { IconName } from './icons.js';
import type { Locale } from './locale.js';

/** The fixed palette of area hues; the web exposes each one as `--area-<name>`. */
export const AREA_COLORS = [
  'teal',
  'sky',
  'violet',
  'amber',
  'rose',
  'lime',
  'orange',
  'cyan',
  'fuchsia',
  'emerald',
  'indigo',
] as const;
export type AreaColor = (typeof AREA_COLORS)[number];

export interface DefaultLifeArea {
  key: string;
  color: AreaColor;
  icon: IconName;
  name: Record<Locale, string>;
}

/** The areas every new account starts with, in wheel order. Users may rename, archive and add areas. */
export const DEFAULT_LIFE_AREAS: readonly DefaultLifeArea[] = [
  { key: 'health', color: 'emerald', icon: 'activity', name: { en: 'Health', 'pt-BR': 'Saúde' } },
  { key: 'emotional', color: 'rose', icon: 'heart', name: { en: 'Emotional', 'pt-BR': 'Emocional' } },
  { key: 'intellectual', color: 'sky', icon: 'brain', name: { en: 'Intellectual', 'pt-BR': 'Intelectual' } },
  { key: 'career', color: 'indigo', icon: 'briefcase', name: { en: 'Career', 'pt-BR': 'Carreira' } },
  { key: 'financial', color: 'amber', icon: 'coins', name: { en: 'Financial', 'pt-BR': 'Financeiro' } },
  { key: 'family', color: 'orange', icon: 'home', name: { en: 'Family', 'pt-BR': 'Família' } },
  {
    key: 'relationship',
    color: 'fuchsia',
    icon: 'hand-heart',
    name: { en: 'Relationship', 'pt-BR': 'Relacionamento' },
  },
  { key: 'social', color: 'cyan', icon: 'users', name: { en: 'Social', 'pt-BR': 'Social' } },
  { key: 'spiritual', color: 'violet', icon: 'lotus', name: { en: 'Spiritual', 'pt-BR': 'Espiritual' } },
  { key: 'contribution', color: 'teal', icon: 'gift', name: { en: 'Contribution', 'pt-BR': 'Contribuição' } },
  { key: 'leisure', color: 'lime', icon: 'palette', name: { en: 'Leisure', 'pt-BR': 'Lazer' } },
];
