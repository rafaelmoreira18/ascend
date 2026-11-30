import { Injectable } from '@nestjs/common';
import type { Locale, Theme } from '@ascend/domain';
import { Db } from '../../database/db.service';

export interface UserRow {
  id: string;
  kind: 'guest' | 'member';
  email: string | null;
  display_name: string;
  locale: Locale;
  timezone: string;
  sound_enabled: boolean;
  theme: Theme;
  expires_at: Date | null;
}

export interface ProfileChanges {
  displayName?: string;
  locale?: Locale;
  timezone?: string;
  theme?: Theme;
  soundEnabled?: boolean;
}

const COLUMNS = 'id, kind, email, display_name, locale, timezone, sound_enabled, theme, expires_at';

/** Statements on `users` and `login_tokens`, the identity tables only this module touches. */
@Injectable()
export class AuthSql {
  constructor(private readonly db: Db) {}

  async insertGuest(
    id: string,
    displayName: string,
    locale: Locale,
    timezone: string,
    ttlHours: number,
  ): Promise<UserRow> {
    const row = await this.db.one<UserRow>(
      `INSERT INTO users (id, kind, display_name, locale, timezone, expires_at)
       VALUES ($1, 'guest', $2, $3, $4, now() + make_interval(hours => $5))
       RETURNING ${COLUMNS}`,
      [id, displayName, locale, timezone, ttlHours],
    );
    return row!;
  }

  async insertMember(
    id: string,
    email: string,
    displayName: string,
    locale: Locale,
    timezone: string,
  ): Promise<UserRow> {
    const row = await this.db.one<UserRow>(
      `INSERT INTO users (id, kind, email, display_name, locale, timezone)
       VALUES ($1, 'member', $2, $3, $4, $5)
       RETURNING ${COLUMNS}`,
      [id, email, displayName, locale, timezone],
    );
    return row!;
  }

  findUser(id: string): Promise<UserRow | undefined> {
    return this.db.one(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
  }

  findMemberByEmail(email: string): Promise<UserRow | undefined> {
    return this.db.one(`SELECT ${COLUMNS} FROM users WHERE email = $1 AND kind = 'member'`, [email]);
  }

  /** Turns a guest into a member in place: the id and every row it owns stay where they are. */
  upgradeGuest(id: string, email: string, displayName: string | null): Promise<UserRow | undefined> {
    return this.db.one(
      `UPDATE users
       SET kind = 'member', email = $2, expires_at = NULL, display_name = coalesce($3, display_name)
       WHERE id = $1 AND kind = 'guest' AND expires_at > now()
       RETURNING ${COLUMNS}`,
      [id, email, displayName],
    );
  }

  async updateProfile(id: string, changes: ProfileChanges): Promise<void> {
    await this.db.execute(
      `UPDATE users
       SET display_name = coalesce($2, display_name), locale = coalesce($3, locale),
           timezone = coalesce($4, timezone), theme = coalesce($5, theme),
           sound_enabled = coalesce($6, sound_enabled)
       WHERE id = $1`,
      [
        id,
        changes.displayName ?? null,
        changes.locale ?? null,
        changes.timezone ?? null,
        changes.theme ?? null,
        changes.soundEnabled ?? null,
      ],
    );
  }

  /** One statement: every table of the user goes with it through ON DELETE CASCADE. */
  async deleteUser(id: string): Promise<void> {
    await this.db.execute('DELETE FROM users WHERE id = $1', [id]);
  }

  async recentTokenCount(email: string, minutes: number): Promise<number> {
    const row = await this.db.one<{ count: number }>(
      `SELECT count(*)::int AS count FROM login_tokens
       WHERE email = $1 AND created_at > now() - make_interval(mins => $2)`,
      [email, minutes],
    );
    return row?.count ?? 0;
  }

  async insertLoginToken(
    id: string,
    email: string,
    tokenHash: Buffer,
    guestUserId: string | null,
    ttlMinutes: number,
  ): Promise<void> {
    await this.db.execute(
      `INSERT INTO login_tokens (id, email, token_hash, guest_user_id, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
      [id, email, tokenHash, guestUserId, ttlMinutes],
    );
  }

  /**
   * Marks the token as used and returns it, only if it was still valid. Two requests with the same token
   * race on the row: the second one waits, then finds it consumed.
   */
  consumeLoginToken(tokenHash: Buffer): Promise<{ email: string; guest_user_id: string | null } | undefined> {
    return this.db.one(
      `UPDATE login_tokens SET consumed_at = now()
       WHERE token_hash = $1 AND consumed_at IS NULL AND expires_at > now()
       RETURNING email, guest_user_id`,
      [tokenHash],
    );
  }
}
