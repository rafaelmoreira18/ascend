import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { buildOpenApi } from '../src/app.setup';
import { loadEnvFile } from '../src/config/app-config';
import { UNSCOPED_TABLES } from '../src/database/unscoped-tables';
import type { TestApp } from './support/app';
import { createTestApp } from './support/app';

const ROOT = path.resolve(__dirname, '../../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** Columns the data model states once for every table instead of repeating them in each row. */
const IMPLIED_COLUMNS = new Set(['created_at', 'updated_at']);

interface DocumentedTable {
  columns: string[];
  unscoped: boolean;
}

/**
 * The tables of `docs/03-data-model.md`: rows whose first cell is a table name in backticks. A column is
 * the first backticked word of each comma-separated entry of the second cell; what follows it (type,
 * `NULL`, the values of an enumeration in parentheses) is commentary.
 */
function documentedTables(markdown: string): Map<string, DocumentedTable> {
  const tables = new Map<string, DocumentedTable>();
  for (const line of markdown.split('\n')) {
    const row = /^\| `([a-z_]+)`( \(no RLS\))? \| (.+?) \|/.exec(line);
    if (!row || !/^`[a-z_]+`/.test(row[3]!)) continue;
    const entries = row[3]!.replace(/\([^)]*\)/g, '').split(',');
    const columns = entries.flatMap((entry) => {
      const name = /^\s*`([a-z_]+)[ `]/.exec(entry)?.[1];
      return name ? [name] : [];
    });
    tables.set(row[1]!, { columns, unscoped: Boolean(row[2]) });
  }
  return tables;
}

const normalizeRoute = (route: string) => route.replace(/\{[^}]+\}/g, '{}');

describe('the docs describe the code', () => {
  describe('docs/03-data-model.md and the migrated schema', () => {
    const documented = documentedTables(read('docs/03-data-model.md'));
    const real = new Map<string, string[]>();

    beforeAll(async () => {
      loadEnvFile();
      const owner = new Client({ connectionString: process.env.TEST_DATABASE_OWNER_URL });
      await owner.connect();
      try {
        const { rows } = await owner.query<{ table_name: string; column_name: string }>(
          `SELECT table_name, column_name FROM information_schema.columns
           WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`,
        );
        for (const row of rows)
          real.set(row.table_name, [...(real.get(row.table_name) ?? []), row.column_name]);
      } finally {
        await owner.end();
      }
    });

    it('lists every table, and no table that does not exist', () => {
      expect([...documented.keys()].sort()).toEqual([...real.keys()].sort());
    });

    it('lists every column of every table, and no column that does not exist', () => {
      const differences: string[] = [];
      for (const [table, columns] of real) {
        const inDoc = new Set(documented.get(table)?.columns ?? []);
        for (const column of columns) {
          if (!inDoc.has(column) && !IMPLIED_COLUMNS.has(column))
            differences.push(`${table}.${column} is not documented`);
        }
        for (const column of inDoc) {
          if (!columns.includes(column))
            differences.push(`${table}.${column} is documented but does not exist`);
        }
      }
      expect(differences).toEqual([]);
    });

    it('marks as "no RLS" exactly the tables of unscoped-tables.ts', () => {
      const marked = [...documented].filter(([, table]) => table.unscoped).map(([name]) => name);
      // The three identity tables are under a heading that says it for all of them.
      expect([...marked, 'users', 'sessions', 'login_tokens'].sort()).toEqual(
        Object.keys(UNSCOPED_TABLES).sort(),
      );
      const architecture = read('docs/02-architecture.md');
      for (const table of Object.keys(UNSCOPED_TABLES)) expect(architecture).toContain(`\`${table}\``);
    });
  });

  describe('docs/04-api.md and the routes', () => {
    let test: TestApp;
    const real = new Set<string>();

    beforeAll(async () => {
      test = await createTestApp();
      for (const [route, operations] of Object.entries(buildOpenApi(test.app).paths)) {
        for (const method of Object.keys(operations as object)) {
          real.add(`${method.toUpperCase()} ${normalizeRoute(route.replace(/^\/api\/v1/, ''))}`);
        }
      }
    });

    afterAll(async () => {
      await test.close();
    });

    it('names every error code the API can answer with', () => {
      const doc = read('docs/04-api.md');
      const codes = new Set<string>();
      const walk = (folder: string): void => {
        for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
          const file = path.join(folder, entry.name);
          if (entry.isDirectory()) walk(file);
          else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
            const source = fs.readFileSync(file, 'utf8');
            for (const match of source.matchAll(/(?:conflict|AppError)\(\s*(?:\d+,\s*)?'([a-z_]+)'/g)) {
              codes.add(match[1]!);
            }
            for (const match of source.matchAll(/^\s+\d{3}: '([a-z_]+)',$/gm)) codes.add(match[1]!);
          }
        }
      };
      walk(path.join(ROOT, 'apps/api/src'));
      expect(codes.size).toBeGreaterThan(20);
      expect([...codes].filter((code) => !doc.includes(`\`${code}\``))).toEqual([]);
    });

    it('names every route of the API, and no route that does not exist', () => {
      const documented = new Set(
        [...read('docs/04-api.md').matchAll(/`(GET|POST|PUT|PATCH|DELETE) (\/[^`?\s]*)/g)].map(
          (match) => `${match[1]} ${normalizeRoute(match[2]!)}`,
        ),
      );
      expect([...documented].sort()).toEqual([...real].sort());
    });

    it('is the document committed in packages/contracts (run `npm run api:sync` after changing a route or a DTO)', () => {
      const committed = JSON.parse(read('packages/contracts/openapi.json')) as {
        paths: object;
        components: object;
      };
      const built = JSON.parse(JSON.stringify(buildOpenApi(test.app))) as {
        paths: object;
        components: object;
      };
      expect(committed.paths).toEqual(built.paths);
      expect(committed.components).toEqual(built.components);
    });
  });

  describe('docs/02-architecture.md, the API README and the modules', () => {
    const modules = fs
      .readdirSync(path.join(ROOT, 'apps/api/src/modules'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    it('gives every module a README', () => {
      for (const name of modules) {
        expect(fs.existsSync(path.join(ROOT, 'apps/api/src/modules', name, 'README.md'))).toBe(true);
      }
    });

    it('lists the real modules in the architecture', () => {
      const markdown = read('docs/02-architecture.md');
      const paragraph = markdown.slice(
        markdown.indexOf('Module boundaries in the API'),
        markdown.indexOf('## Runtime'),
      );
      const listed = new Set([...paragraph.matchAll(/`([a-z]+)`/g)].map((match) => match[1]!));
      expect(modules.filter((name) => !listed.has(name))).toEqual([]);
    });

    it('lists the real modules in the API README', () => {
      const tree = read('apps/api/README.md');
      const listed = [...tree.matchAll(/^ {4}([a-z]+)\/ /gm)].map((match) => match[1]!).sort();
      expect(listed).toEqual(modules);
    });
  });
});
