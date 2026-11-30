import { HABIT_TEMPLATES } from '@ascend/domain';
import type { QueryRunner } from 'typeorm';

/**
 * Makes `habit_templates` equal to the catalog in `@ascend/domain`. Runs as the owner at the end of every
 * migration, so adding or rewording a template is a code change, never a data migration.
 */
export async function syncHabitTemplates(runner: QueryRunner): Promise<void> {
  const rows = HABIT_TEMPLATES.map((template, position) => ({ ...template, position }));
  await runner.query(
    `INSERT INTO habit_templates (key, kind, name_key, detail_key, icon, target, unit, area_key, xp, position)
     SELECT x.key, x.kind, x."nameKey", x."detailKey", x.icon, x.target, x.unit, x."areaKey", x.xp, x.position
     FROM jsonb_to_recordset($1::jsonb) AS x(
       key text, kind text, "nameKey" text, "detailKey" text, icon text, target int, unit text,
       "areaKey" text, xp int, position int)
     ON CONFLICT (key) DO UPDATE SET
       kind = excluded.kind, name_key = excluded.name_key, detail_key = excluded.detail_key,
       icon = excluded.icon, target = excluded.target, unit = excluded.unit, area_key = excluded.area_key,
       xp = excluded.xp, position = excluded.position`,
    [JSON.stringify(rows)],
  );
  await runner.query('DELETE FROM habit_templates WHERE NOT (key = ANY($1::text[]))', [
    rows.map((row) => row.key),
  ]);
}
