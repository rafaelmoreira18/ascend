import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Dictionary } from '@/app/feature';
import { loadLocale } from './index';

/** Every dictionary of the app: `resources[locale][namespace]`. */
const resources = { en: await loadLocale('en'), 'pt-BR': await loadLocale('pt-BR') };

/** `a.b.c` -> value, for every leaf of a dictionary. */
function flatten(dictionary: Dictionary, prefix = ''): Map<string, string> {
  const leaves = new Map<string, string>();
  for (const [key, value] of Object.entries(dictionary)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') leaves.set(full, value);
    else for (const [inner, text] of flatten(value, full)) leaves.set(inner, text);
  }
  return leaves;
}

const placeholders = (text: string) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();

const namespaces = Object.keys(resources.en);

describe('dictionaries', () => {
  it('pt-BR has the same namespaces as en', () => {
    expect(Object.keys(resources['pt-BR']).sort()).toEqual([...namespaces].sort());
  });

  it.each(namespaces)('%s: every key exists in pt-BR, with nothing extra and nothing empty', (namespace) => {
    const en = flatten(resources.en[namespace] as Dictionary);
    const pt = flatten(resources['pt-BR'][namespace] as Dictionary);
    const missing = [...en.keys()].filter((key) => !pt.has(key));
    const extra = [...pt.keys()].filter((key) => !en.has(key));
    const empty = [...pt].filter(([, text]) => !text.trim()).map(([key]) => key);
    expect({ missing, extra, empty }).toEqual({ missing: [], extra: [], empty: [] });
  });

  it.each(namespaces)('%s: both languages interpolate the same variables', (namespace) => {
    const en = flatten(resources.en[namespace] as Dictionary);
    const pt = flatten(resources['pt-BR'][namespace] as Dictionary);
    const different = [...en].filter(
      ([key, text]) =>
        pt.has(key) && placeholders(text).join() !== placeholders(pt.get(key) as string).join(),
    );
    expect(different.map(([key]) => key)).toEqual([]);
  });

  it('every key used in the source exists in the en dictionary', () => {
    const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const files = fs
      .readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
    const unknown: string[] = [];
    for (const file of files) {
      const source = fs.readFileSync(path.join(src, file), 'utf8');
      // Static keys only: `t('ns:path')`, `labelKey: 'ns:path'`, `titleKey: 'ns:path'`.
      for (const match of source.matchAll(/(?:\bt\(|Key:\s*)'([a-z][\w-]*):([\w.-]+)'/gi)) {
        const [, namespace, key] = match as unknown as [string, string, string];
        const leaves = resources.en[namespace] ? flatten(resources.en[namespace]) : null;
        // Plural keys are written without their suffix.
        if (!leaves || !(leaves.has(key) || leaves.has(`${key}_one`) || leaves.has(`${key}_other`))) {
          unknown.push(`${file}: ${namespace}:${key}`);
        }
      }
    }
    expect(unknown).toEqual([]);
  });
});
