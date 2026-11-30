import { Injectable } from '@nestjs/common';
import type { Day, GoalStatus, GoalTransition } from '@ascend/domain';
import { XP, dayOf, goalTransition } from '@ascend/domain';
import { QueryFailedError } from 'typeorm';
import { conflict, notFound, validationFailed } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { XpService } from '../xp/xp.service';
import type { GoalDetailDto, GoalDto, GoalInputDto, GoalPatchDto, GoalResultDto } from './dto/goal.dto';
import { GoalReader } from './goal-reader.service';
import type { GoalFields } from './goals.sql';
import { GoalsSql } from './goals.sql';

/** The ledger keeps one row per achievement; a goal reopened and achieved again earns again. */
const ANY_DAY = { from: '0001-01-01', to: '9999-12-31' } as const;

@Injectable()
export class GoalsService {
  constructor(
    private readonly sql: GoalsSql,
    private readonly reader: GoalReader,
    private readonly xp: XpService,
  ) {}

  list(user: AuthContext, status: GoalStatus | undefined): Promise<GoalDto[]> {
    return this.reader.list(today(user), { status });
  }

  async get(user: AuthContext, id: string): Promise<GoalDetailDto> {
    const goal = await this.reader.detail(id, today(user));
    if (!goal) throw notFound('Goal');
    return goal;
  }

  async create(user: AuthContext, input: GoalInputDto): Promise<GoalDetailDto> {
    const id = uuidv7();
    const fields: GoalFields = {
      lifeAreaId: input.lifeAreaId ?? null,
      title: input.title,
      result: input.result,
      purpose: input.purpose,
      targetDate: input.targetDate ?? null,
      imageFileId: input.imageFileId ?? null,
    };
    const position = await this.sql.nextPosition();
    await guardReferences(() => this.sql.insert(id, fields, position));
    return this.get(user, id);
  }

  async update(user: AuthContext, id: string, patch: GoalPatchDto): Promise<GoalDetailDto> {
    const current = await this.sql.findForUpdate(id);
    if (!current) throw notFound('Goal');
    const fields: GoalFields = {
      // `undefined` keeps the value; `null` clears the fields that can be empty.
      lifeAreaId: patch.lifeAreaId === undefined ? current.life_area_id : patch.lifeAreaId,
      title: patch.title ?? current.title,
      result: patch.result ?? current.result,
      purpose: patch.purpose ?? current.purpose,
      targetDate: patch.targetDate === undefined ? current.target_date : patch.targetDate,
      imageFileId: patch.imageFileId === undefined ? current.image_file_id : patch.imageFileId,
    };
    await guardReferences(() => this.sql.update(id, fields));
    return this.get(user, id);
  }

  /**
   * achieve, archive and reopen. Asking for the state the goal is already in changes nothing, so a
   * replayed request is harmless. Achieving awards the XP on the day it happens; reopening an achieved
   * goal takes it back.
   */
  async transition(user: AuthContext, id: string, transition: GoalTransition): Promise<GoalResultDto> {
    const day = today(user);
    const current = await this.sql.findForUpdate(id);
    if (!current) throw notFound('Goal');

    const next = goalTransition(current.status, transition);
    if (next === 'refused') {
      throw conflict(`goal_${current.status}`, `Reopen the goal first: it is ${current.status}`);
    }
    if (next !== 'same') {
      await this.sql.setStatus(id, next.to);
      if (next.to === 'achieved') {
        await this.xp.award({ sourceType: 'goal', sourceId: id, day }, XP.goalAchieved);
      } else if (current.status === 'achieved') {
        for (const award of await this.awards(id)) {
          await this.xp.revoke({ sourceType: 'goal', sourceId: id, day: award.day });
        }
      }
    }

    const goal = (await this.reader.one(id, day)) as GoalDto;
    const xpAwarded = (await this.awards(id)).reduce((sum, award) => sum + award.amount, 0);
    return { ...goal, xpAwarded, account: await this.xp.progress() };
  }

  private awards(id: string): Promise<Array<{ day: Day; amount: number }>> {
    return this.xp.awardsBetween('goal', id, ANY_DAY.from, ANY_DAY.to);
  }
}

function today(user: AuthContext): Day {
  return dayOf(new Date(), user.timezone);
}

/**
 * A life area or file that does not exist for this user fails the composite foreign key (the id of
 * another user's row fails the same way). Name the field instead of answering with a bare 422.
 */
async function guardReferences(write: () => Promise<void>): Promise<void> {
  try {
    await write();
  } catch (error) {
    if (error instanceof QueryFailedError) {
      const driver = error.driverError as { code?: string; constraint?: string };
      if (driver.code === '23503') {
        const field = driver.constraint?.includes('image_file') ? 'imageFileId' : 'lifeAreaId';
        throw validationFailed({ [field]: ['notFound'] }, `${field} does not name one of your records`);
      }
    }
    throw error;
  }
}
