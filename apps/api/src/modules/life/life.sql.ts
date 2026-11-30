import { Injectable } from '@nestjs/common';
import type { AreaColor, Day } from '@ascend/domain';
import { Db } from '../../database/db.service';

export interface LifeAreaRow {
  id: string;
  key: string;
  name: string;
  color: AreaColor;
  icon: string;
  position: number;
  archived_at: Date | null;
}

export interface NewLifeArea {
  id: string;
  key: string;
  name: string;
  color: string;
  icon: string;
  position: number;
}

export interface AssessmentRow {
  id: string;
  assessed_on: Day;
  note: string | null;
}

export interface ScoreRow {
  assessment_id: string;
  life_area_id: string;
  score: number;
}

const AREA_COLUMNS = 'id, key, name, color, icon, position, archived_at';

/** Every statement on `life_areas`, `wheel_assessments` and `wheel_scores`. Row level security scopes them. */
@Injectable()
export class LifeSql {
  constructor(private readonly db: Db) {}

  /** Active areas in wheel order, then the archived ones. */
  areas(includeArchived: boolean): Promise<LifeAreaRow[]> {
    return this.db.query(
      `SELECT ${AREA_COLUMNS} FROM life_areas
       WHERE ($1 OR archived_at IS NULL)
       ORDER BY (archived_at IS NOT NULL), position, created_at, id`,
      [includeArchived],
    );
  }

  /**
   * Locks every area of the user: creating, moving and archiving all renumber or count them, so two of
   * those requests must run one after the other.
   */
  lockAreas(): Promise<LifeAreaRow[]> {
    return this.db.query(
      `SELECT ${AREA_COLUMNS} FROM life_areas
       ORDER BY (archived_at IS NOT NULL), position, created_at, id
       FOR UPDATE`,
    );
  }

  async insertAreas(areas: NewLifeArea[]): Promise<void> {
    await this.db.execute(
      `INSERT INTO life_areas (id, user_id, key, name, color, icon, position)
       SELECT x.id, app.current_user_id(), x.key, x.name, x.color, x.icon, x.position
       FROM jsonb_to_recordset($1::jsonb)
         AS x(id uuid, key text, name text, color text, icon text, position int)`,
      [JSON.stringify(areas)],
    );
  }

  async updateArea(id: string, changes: Pick<NewLifeArea, 'name' | 'color' | 'icon'>): Promise<void> {
    await this.db.execute('UPDATE life_areas SET name = $2, color = $3, icon = $4 WHERE id = $1', [
      id,
      changes.name,
      changes.color,
      changes.icon,
    ]);
  }

  /** Writes the order of the wheel: each id gets its index in the list. */
  async setPositions(ids: string[]): Promise<void> {
    await this.db.execute(
      `UPDATE life_areas a SET position = x.position - 1
       FROM unnest($1::uuid[]) WITH ORDINALITY AS x(id, position)
       WHERE a.id = x.id AND a.position <> x.position - 1`,
      [ids],
    );
  }

  async setArchived(id: string, archived: boolean, position: number): Promise<void> {
    await this.db.execute(
      `UPDATE life_areas
       SET archived_at = CASE WHEN $2 THEN coalesce(archived_at, now()) END, position = $3
       WHERE id = $1`,
      [id, archived, position],
    );
  }

  async hasAssessment(): Promise<boolean> {
    const row = await this.db.one<{ assessed: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM wheel_assessments) AS assessed',
    );
    return row?.assessed ?? false;
  }

  assessments(): Promise<AssessmentRow[]> {
    return this.db.query('SELECT id, assessed_on, note FROM wheel_assessments ORDER BY assessed_on DESC');
  }

  assessmentOn(day: Day): Promise<AssessmentRow | undefined> {
    return this.db.one('SELECT id, assessed_on, note FROM wheel_assessments WHERE assessed_on = $1', [day]);
  }

  scores(assessmentIds: string[]): Promise<ScoreRow[]> {
    if (assessmentIds.length === 0) return Promise.resolve([]);
    return this.db.query(
      'SELECT assessment_id, life_area_id, score FROM wheel_scores WHERE assessment_id = ANY($1::uuid[])',
      [assessmentIds],
    );
  }

  /** One assessment per day: a second write on the same day replaces the note and keeps the id. */
  async upsertAssessment(id: string, day: Day, note: string | null): Promise<string> {
    const row = await this.db.one<{ id: string }>(
      `INSERT INTO wheel_assessments (id, user_id, assessed_on, note)
       VALUES ($1, app.current_user_id(), $2, $3)
       ON CONFLICT (user_id, assessed_on) DO UPDATE SET note = excluded.note
       RETURNING id`,
      [id, day, note],
    );
    return row!.id;
  }

  async replaceScores(
    assessmentId: string,
    scores: Array<{ lifeAreaId: string; score: number }>,
  ): Promise<void> {
    await this.db.execute('DELETE FROM wheel_scores WHERE assessment_id = $1', [assessmentId]);
    await this.db.execute(
      `INSERT INTO wheel_scores (assessment_id, life_area_id, user_id, score)
       SELECT $1, x."lifeAreaId", app.current_user_id(), x.score
       FROM jsonb_to_recordset($2::jsonb) AS x("lifeAreaId" uuid, score smallint)`,
      [assessmentId, JSON.stringify(scores)],
    );
  }
}
