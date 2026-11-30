import { Injectable } from '@nestjs/common';
import { dayOf } from '@ascend/domain';
import { Db } from '../../database/db.service';
import { planDays } from './demo-plan';
import type { DemoSeedContext, DemoSeedInput, DemoSeedStep } from './demo-seed.types';
import { seededRandom } from './random';

/** The same seed for every visitor: demos differ only in the dates, which always end today. */
const SEED = 20_260_901;

/**
 * Fills a new guest account with believable history. It is a registry: each step registers itself when
 * its module starts, and `seed` runs them in order. A new feature adds its demo data by providing one
 * more step from its own module (import `DemoModule`, call `register` in `onModuleInit`); nothing here
 * changes.
 */
@Injectable()
export class DemoSeeder {
  private readonly steps: DemoSeedStep[] = [];

  constructor(private readonly db: Db) {}

  register(step: DemoSeedStep): void {
    if (this.steps.some((existing) => existing.name === step.name)) {
      throw new Error(`Demo seed step registered twice: ${step.name}`);
    }
    this.steps.push(step);
    this.steps.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }

  get stepNames(): string[] {
    return this.steps.map((step) => step.name);
  }

  /** Runs inside the transaction that created the guest, which already acts as that user. */
  async seed(input: DemoSeedInput): Promise<void> {
    const today = dayOf(input.now ?? new Date(), input.timezone);
    const random = seededRandom(SEED);
    const areas = await this.db.query<{ key: string; id: string }>('SELECT key, id FROM life_areas');
    const context: DemoSeedContext = {
      userId: input.userId,
      locale: input.locale,
      timezone: input.timezone,
      today,
      days: planDays(today, random),
      random,
      areas: new Map(areas.map((area) => [area.key, area.id])),
      refs: new Map(),
    };
    for (const step of this.steps) await step.run(context);
  }
}
