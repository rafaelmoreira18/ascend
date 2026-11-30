import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { XP, checkAssessment, dayOf, isWritableDay, lowestAreas, wheelAverage } from '@ascend/domain';
import { AppError, validationFailed } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { XpService } from '../xp/xp.service';
import type { WheelAssessmentDto, WheelAssessmentInputDto, WheelAssessmentResultDto } from './dto/wheel.dto';
import type { AssessmentRow, ScoreRow } from './life.sql';
import { LifeSql } from './life.sql';

/** Wheel assessments: one per day, a score for every active area, XP for doing it. */
@Injectable()
export class WheelService {
  constructor(
    private readonly sql: LifeSql,
    private readonly xp: XpService,
  ) {}

  /** Newest first, each with its scores in the order of the wheel. */
  async list(): Promise<WheelAssessmentDto[]> {
    const assessments = await this.sql.assessments();
    return this.present(assessments);
  }

  /**
   * States the assessment of a day (it is not an increment): a second write on the same day replaces
   * the scores and the note, and the XP is awarded once.
   */
  async put(user: AuthContext, day: Day, input: WheelAssessmentInputDto): Promise<WheelAssessmentResultDto> {
    const today = dayOf(new Date(), user.timezone);
    if (!isWritableDay(day, today)) {
      throw new AppError(
        422,
        'day_out_of_range',
        `day must be between seven days ago and tomorrow (today is ${today})`,
      );
    }
    // The lock keeps the set of active areas still while the scores are checked against it.
    const areas = await this.sql.lockAreas();
    const active = areas.filter((area) => !area.archived_at).map((area) => area.id);
    const problem = checkAssessment(input.scores, active);
    if (problem) {
      throw validationFailed(
        { scores: [problem] },
        `scores must rate every active life area once (${problem})`,
      );
    }

    const id = await this.sql.upsertAssessment(uuidv7(), day, input.note || null);
    await this.sql.replaceScores(id, input.scores);
    const source = { sourceType: 'wheel' as const, sourceId: id, day };
    await this.xp.award(source, XP.wheel);

    const [assessment] = await this.present([(await this.sql.assessmentOn(day)) as AssessmentRow]);
    return { ...assessment!, xpAwarded: XP.wheel, progress: await this.xp.progress() };
  }

  private async present(assessments: AssessmentRow[]): Promise<WheelAssessmentDto[]> {
    const areas = await this.sql.areas(true);
    const order = new Map(areas.map((area, index) => [area.id, index]));
    const active = areas.filter((area) => !area.archived_at).map((area) => area.id);
    const byAssessment = new Map<string, ScoreRow[]>();
    for (const score of await this.sql.scores(assessments.map((assessment) => assessment.id))) {
      const list = byAssessment.get(score.assessment_id) ?? [];
      list.push(score);
      byAssessment.set(score.assessment_id, list);
    }
    return assessments.map((assessment) => {
      const scores = (byAssessment.get(assessment.id) ?? [])
        .map((row) => ({ lifeAreaId: row.life_area_id, score: row.score }))
        .sort((a, b) => (order.get(a.lifeAreaId) ?? 0) - (order.get(b.lifeAreaId) ?? 0));
      return {
        id: assessment.id,
        day: assessment.assessed_on,
        note: assessment.note,
        scores,
        average: wheelAverage(scores),
        lowest: lowestAreas(scores, active),
      };
    });
  }
}
