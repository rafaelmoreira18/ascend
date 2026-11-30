import { Injectable } from '@nestjs/common';
import type { Locale } from '@ascend/domain';
import type { CookieOptions, Response } from 'express';
import type { AuthContext } from '../../common/auth-context';
import { SESSION_COOKIE } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { hashToken, newToken } from '../../common/tokens';
import { AppConfig } from '../../config/app-config';
import { Db } from '../../database/db.service';

export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

interface SessionRow {
  id: string;
  user_id: string;
  kind: 'guest' | 'member';
  timezone: string;
  locale: Locale;
  stale: boolean;
  renewable: boolean;
}

export interface ResolvedSession {
  auth: AuthContext;
  /** Set when this request extended the session: the cookie has to carry the new expiry too. */
  renewedUntil: Date | null;
}

/**
 * The expiry a session gets when it is issued or renewed: the TTL from now, never beyond the life of a
 * guest. `$ttl` is the placeholder of SESSION_TTL_DAYS, `account` the expression of `users.expires_at`.
 */
const freshExpiry = (ttl: string, account: string) =>
  `least(now() + make_interval(days => ${ttl}), ${account})`;

/**
 * Sessions are opaque: the cookie carries a random 256-bit token and the database keeps only its
 * SHA-256, so neither a database dump nor a log line is enough to impersonate anyone, and deleting the
 * row signs the device out at once.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly db: Db,
    private readonly config: AppConfig,
  ) {}

  /** Opens a session inside the current transaction. A guest's session never outlives the guest. */
  async issue(
    userId: string,
    userAgent: string | undefined,
    userExpiresAt: Date | null,
  ): Promise<IssuedSession> {
    const token = newToken();
    const row = await this.db.one<{ expires_at: Date }>(
      `INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, ${freshExpiry('$5', '$6::timestamptz')})
       RETURNING expires_at`,
      [
        uuidv7(),
        userId,
        hashToken(token),
        userAgent?.slice(0, 400) ?? null,
        this.config.sessionTtlDays,
        userExpiresAt,
      ],
    );
    return { token, expiresAt: row!.expires_at };
  }

  /**
   * Who a cookie belongs to, or null. Runs before the request transaction exists.
   *
   * The expiry slides: a session in use ends SESSION_TTL_DAYS after its last use, not after sign-in. It
   * is pushed forward only once it has fallen a day behind what a new session would get (half the TTL
   * when the TTL is shorter than two days), so an active user costs one write and one `Set-Cookie` a
   * day. A guest's session is already as long as the guest and never moves.
   */
  async resolve(token: string): Promise<ResolvedSession | null> {
    const ttl = this.config.sessionTtlDays;
    const [row] = await this.db.unscoped<SessionRow>(
      `SELECT s.id, s.user_id, u.kind, u.timezone, u.locale,
              s.last_seen_at < now() - interval '5 minutes' AS stale,
              s.expires_at < ${freshExpiry('$2', 'u.expires_at')} - make_interval(hours => least(24, $2 * 12))
                AS renewable
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND (u.expires_at IS NULL OR u.expires_at > now())`,
      [hashToken(token), ttl],
    );
    if (!row) return null;
    let renewedUntil: Date | null = null;
    if (row.renewable) {
      const [renewed] = await this.db.unscoped<{ expires_at: Date }>(
        `UPDATE sessions s SET expires_at = ${freshExpiry('$2', 'u.expires_at')}, last_seen_at = now()
         FROM users u
         WHERE s.id = $1 AND u.id = s.user_id
         RETURNING s.expires_at`,
        [row.id, ttl],
      );
      renewedUntil = renewed?.expires_at ?? null;
    } else if (row.stale) {
      // Coarse on purpose: one write every few minutes per session, not one per request.
      await this.db.unscopedExecute('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [row.id]);
    }
    return {
      auth: {
        userId: row.user_id,
        sessionId: row.id,
        kind: row.kind,
        timezone: row.timezone,
        locale: row.locale,
      },
      renewedUntil,
    };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.db.execute('DELETE FROM sessions WHERE id = $1', [sessionId]);
  }

  setCookie(response: Response, session: IssuedSession): void {
    response.cookie(SESSION_COOKIE, session.token, { ...this.cookieOptions(), expires: session.expiresAt });
  }

  clearCookie(response: Response): void {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, secure: this.config.cookieSecure, sameSite: 'lax', path: '/' };
  }
}
