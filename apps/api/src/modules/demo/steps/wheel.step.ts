import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { XP, addDays } from '@ascend/domain';
import { uuidv7 } from '../../../common/ids';
import { Db } from '../../../database/db.service';
import { insertXpEvents } from '../bulk';
import { demoContent } from '../content/demo-content';
import type { DemoSeedContext, DemoSeedStep } from '../demo-seed.types';
import { DemoSeeder } from '../demo-seeder.service';

/** Days before today of each assessment: about a month apart, the last one two days ago. */
const ASSESSED_DAYS_AGO = [63, 32, 2] as const;

/**
 * Score of each area in the three assessments. The areas with a goal and habits behind them climb;
 * leisure dips when the effort went elsewhere and social stays flat, which is what the notes talk about.
 */
const SCORES: Readonly<Record<string, readonly [number, number, number]>> = {
  health: [4, 5, 7],
  emotional: [5, 6, 7],
  intellectual: [6, 7, 8],
  career: [6, 6, 7],
  financial: [3, 4, 6],
  family: [7, 7, 8],
  relationship: [6, 6, 7],
  social: [5, 5, 5],
  spiritual: [4, 5, 5],
  contribution: [3, 3, 4],
  leisure: [5, 4, 5],
};

@Injectable()
export class WheelDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'wheel';
  readonly order = 300;

  constructor(
    private readonly seeder: DemoSeeder,
    private readonly db: Db,
  ) {}

  onModuleInit(): void {
    this.seeder.register(this);
  }

  async run(context: DemoSeedContext): Promise<void> {
    const notes = demoContent(context.locale).wheelNotes;
    const assessments = ASSESSED_DAYS_AGO.map((daysAgo, index) => ({
      id: uuidv7(),
      assessedOn: addDays(context.today, -daysAgo),
      note: notes[index] ?? null,
    }));
    const scores = assessments.flatMap((assessment, index) =>
      [...context.areas].flatMap(([key, lifeAreaId]) => {
        const score = SCORES[key]?.[index];
        return score === undefined ? [] : [{ assessmentId: assessment.id, lifeAreaId, score }];
      }),
    );

    await this.db.execute(
      `INSERT INTO wheel_assessments (id, user_id, assessed_on, note, created_at)
       SELECT x.id, app.current_user_id(), x."assessedOn", x.note, (x."assessedOn" + time '20:15') AT TIME ZONE $2
       FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, "assessedOn" date, note text)`,
      [JSON.stringify(assessments), context.timezone],
    );
    await this.db.execute(
      `INSERT INTO wheel_scores (assessment_id, life_area_id, user_id, score)
       SELECT x."assessmentId", x."lifeAreaId", app.current_user_id(), x.score
       FROM jsonb_to_recordset($1::jsonb) AS x("assessmentId" uuid, "lifeAreaId" uuid, score smallint)`,
      [JSON.stringify(scores)],
    );
    await insertXpEvents(
      this.db,
      assessments.map((assessment) => ({
        id: uuidv7(),
        day: assessment.assessedOn,
        sourceType: 'wheel' as const,
        sourceId: assessment.id,
        amount: XP.wheel,
      })),
    );
  }
}
