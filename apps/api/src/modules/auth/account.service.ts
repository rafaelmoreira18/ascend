import { Injectable } from '@nestjs/common';
import type { Locale } from '@ascend/domain';
import { dayOf } from '@ascend/domain';
import { notFound } from '../../common/app-error';
import { uuidv7 } from '../../common/ids';
import { AppConfig } from '../../config/app-config';
import { Db } from '../../database/db.service';
import { HabitsService } from '../habits/habits.service';
import { LifeAreasService } from '../life/life-areas.service';
import { XpService } from '../xp/xp.service';
import type { ProfileChanges, UserRow } from './auth.sql';
import { AuthSql } from './auth.sql';
import type { MeDto } from './dto/auth.dto';

const GUEST_NAME: Record<Locale, string> = { en: 'Guest', 'pt-BR': 'Visitante' };

export function isDefaultGuestName(name: string): boolean {
  return Object.values(GUEST_NAME).includes(name);
}

/** A readable first name out of an address: `ana.souza@example.com` becomes `Ana Souza`. */
export function nameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const words = local.split(/[._+-]+/).filter(Boolean);
  const name = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  return (name || email).slice(0, 80);
}

/** Creates accounts and answers "who am I". */
@Injectable()
export class AccountService {
  constructor(
    private readonly db: Db,
    private readonly config: AppConfig,
    private readonly sql: AuthSql,
    private readonly life: LifeAreasService,
    private readonly habits: HabitsService,
    private readonly xp: XpService,
  ) {}

  createGuest(locale: Locale, timezone: string): Promise<UserRow> {
    return this.provision(() =>
      this.sql.insertGuest(uuidv7(), GUEST_NAME[locale], locale, timezone, this.config.guestTtlHours),
    );
  }

  createMember(email: string, locale: Locale, timezone: string): Promise<UserRow> {
    return this.provision(() =>
      this.sql.insertMember(uuidv7(), email, nameFromEmail(email), locale, timezone),
    );
  }

  /**
   * Every account starts with the default life areas and the two system habits. From here on the
   * transaction acts as the new user, which is what lets it write that user's rows through RLS.
   */
  private async provision(insert: () => Promise<UserRow>): Promise<UserRow> {
    const user = await insert();
    await this.db.actAs(user.id);
    const areas = await this.life.provisionDefaults(user.locale);
    await this.habits.provisionSystemHabits(user.locale, areas, dayOf(new Date(), user.timezone));
    return user;
  }

  /** The profile with the progress. The transaction must be acting as this user. */
  async me(userId: string): Promise<MeDto> {
    const user = await this.sql.findUser(userId);
    if (!user) throw notFound('Account');
    return {
      id: user.id,
      kind: user.kind,
      email: user.email,
      displayName: user.display_name,
      locale: user.locale,
      timezone: user.timezone,
      theme: user.theme,
      soundEnabled: user.sound_enabled,
      expiresAt: user.expires_at?.toISOString() ?? null,
      onboarded: await this.life.hasAssessment(),
      progress: await this.xp.progress(),
    };
  }

  async update(userId: string, changes: ProfileChanges): Promise<MeDto> {
    await this.sql.updateProfile(userId, changes);
    return this.me(userId);
  }
}
