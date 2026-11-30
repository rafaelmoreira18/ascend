import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listMigrations } from './migrator';

describe('migration files', () => {
  it('are named NNNN_description.sql, in a gapless sequence', () => {
    const files = listMigrations();
    expect(files.length).toBeGreaterThanOrEqual(10);
    files.forEach((file, index) => {
      expect(file).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
      expect(Number(file.slice(0, 4))).toBe(index + 1);
    });
  });

  it('give every user-owned table its row level security in the file that creates it', () => {
    const dir = path.join(__dirname, 'migrations');
    for (const file of listMigrations()) {
      const sql = fs.readFileSync(path.join(dir, file), 'utf8');
      const owned = [...sql.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)]
        .filter(([, name, body]) => name !== 'sessions' && /\n\s+user_id\s+uuid/.test(body ?? ''))
        .map(([, name]) => name);
      for (const table of owned) expect(sql).toContain(`SELECT app.enable_user_rls('${table}');`);
    }
  });

  it('refuses a file with another naming', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ascend-migrations-'));
    try {
      fs.writeFileSync(path.join(dir, '0001_ok.sql'), '');
      fs.writeFileSync(path.join(dir, 'add-things.sql'), '');
      expect(() => listMigrations(dir)).toThrow('add-things.sql');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
