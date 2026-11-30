import { describe, expect, it } from 'vitest';
import { MAX_HABIT_TARGET, normalizeTarget } from './habits.js';
import { ICON_NAMES } from './icons.js';
import { AREA_COLORS, DEFAULT_LIFE_AREAS } from './life-areas.js';
import { LOCALES } from './locale.js';
import { HABIT_TEMPLATES, HABIT_TEMPLATE_TEXT } from './templates.js';
import { DEFAULT_HABIT_XP } from './xp.js';

describe('default life areas', () => {
  it('are eleven, with unique keys and one colour of the palette each', () => {
    expect(DEFAULT_LIFE_AREAS).toHaveLength(11);
    expect(new Set(DEFAULT_LIFE_AREAS.map((area) => area.key)).size).toBe(11);
    expect(new Set(DEFAULT_LIFE_AREAS.map((area) => area.color))).toEqual(new Set(AREA_COLORS));
    for (const area of DEFAULT_LIFE_AREAS) {
      expect(ICON_NAMES).toContain(area.icon);
      for (const locale of LOCALES) expect(area.name[locale].length).toBeGreaterThan(0);
    }
  });
});

describe('habit templates', () => {
  it('form a catalog of 20 to 30 unique entries', () => {
    expect(HABIT_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    expect(HABIT_TEMPLATES.length).toBeLessThanOrEqual(30);
    expect(new Set(HABIT_TEMPLATES.map((template) => template.key)).size).toBe(HABIT_TEMPLATES.length);
  });

  it('cover every life area and every kind', () => {
    const areas = new Set(HABIT_TEMPLATES.map((template) => template.areaKey));
    expect(areas).toEqual(new Set(DEFAULT_LIFE_AREAS.map((area) => area.key)));
    expect(new Set(HABIT_TEMPLATES.map((template) => template.kind)).size).toBe(5);
  });

  it('are valid habits', () => {
    for (const template of HABIT_TEMPLATES) {
      expect(ICON_NAMES).toContain(template.icon);
      expect(normalizeTarget(template.kind, template.target)).toBe(template.target);
      expect(template.target).toBeLessThanOrEqual(MAX_HABIT_TARGET[template.kind]);
      expect(template.xp).toBe(DEFAULT_HABIT_XP[template.kind]);
      expect(template.unit === null).toBe(template.kind !== 'count' && template.kind !== 'timed');
    }
  });

  it('have complete texts in every locale', () => {
    for (const locale of LOCALES) {
      const text = HABIT_TEMPLATE_TEXT[locale];
      expect(Object.keys(text).sort()).toEqual(HABIT_TEMPLATES.map((template) => template.key).sort());
      for (const template of HABIT_TEMPLATES) {
        const entry = text[template.key];
        expect(entry?.name.length).toBeGreaterThan(0);
        expect(entry?.name.length).toBeLessThanOrEqual(80);
        expect(entry?.detail.length).toBeGreaterThan(0);
        expect(entry?.detail.length).toBeLessThanOrEqual(280);
        expect(Boolean(entry?.unit)).toBe(template.unit !== null);
        expect(template.nameKey).toBe(`habitTemplates.${template.key}.name`);
      }
    }
  });
});
