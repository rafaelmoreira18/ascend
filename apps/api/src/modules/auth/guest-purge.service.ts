import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Db } from '../../database/db.service';

export interface PurgeResult {
  guests: number;
  sessions: number;
  loginTokens: number;
}

/**
 * Hourly housekeeping of the identity tables. Deleting an expired guest is one DELETE: every table the
 * guest owns goes with it through ON DELETE CASCADE (the cascade runs with the rights of the table
 * owner, so it is not held back by row level security).
 */
@Injectable()
export class GuestPurgeService {
  private readonly logger = new Logger('Purge');

  constructor(private readonly db: Db) {}

  @Cron(CronExpression.EVERY_HOUR)
  async scheduled(): Promise<void> {
    try {
      const result = await this.purge();
      if (result.guests || result.sessions || result.loginTokens) {
        this.logger.log(
          `Purged ${result.guests} guests, ${result.sessions} sessions, ${result.loginTokens} links`,
        );
      }
    } catch (error) {
      this.logger.error(`Purge failed: ${(error as Error).message}`);
    }
  }

  async purge(): Promise<PurgeResult> {
    return {
      guests: await this.db.unscopedExecute(`DELETE FROM users WHERE kind = 'guest' AND expires_at < now()`),
      sessions: await this.db.unscopedExecute('DELETE FROM sessions WHERE expires_at < now()'),
      // A day of slack keeps recently expired links around for support questions.
      loginTokens: await this.db.unscopedExecute(
        `DELETE FROM login_tokens WHERE expires_at < now() - interval '1 day'`,
      ),
    };
  }
}
