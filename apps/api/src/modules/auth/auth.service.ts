import { Injectable, Logger } from '@nestjs/common';
import type { Locale } from '@ascend/domain';
import { AppError } from '../../common/app-error';
import type { AuthContext } from '../../common/auth-context';
import { uuidv7 } from '../../common/ids';
import { hashToken, newToken } from '../../common/tokens';
import { AppConfig } from '../../config/app-config';
import { Db } from '../../database/db.service';
import { DemoSeeder } from '../demo/demo-seeder.service';
import { Mailer } from '../mail/mailer';
import { AccountService, isDefaultGuestName, nameFromEmail } from './account.service';
import { AuthSql } from './auth.sql';
import type { DemoRequestDto, MagicLinkConsumeRequestDto, MeDto } from './dto/auth.dto';
import { MAGIC_LINK_TTL_MINUTES, magicLinkMail, magicLinkUrl } from './magic-link.mail';
import type { IssuedSession } from './session.service';
import { SessionService } from './session.service';

/** Links one address may receive per window; beyond it the request is accepted and nothing is sent. */
const MAX_LINKS_PER_ADDRESS = 3;

export interface SignedIn {
  me: MeDto;
  session: IssuedSession;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');

  constructor(
    private readonly db: Db,
    private readonly config: AppConfig,
    private readonly sql: AuthSql,
    private readonly accounts: AccountService,
    private readonly sessions: SessionService,
    private readonly seeder: DemoSeeder,
    private readonly mailer: Mailer,
  ) {}

  /** A guest account of its own for each visitor, already filled with three months of history. */
  async demo(input: DemoRequestDto, userAgent: string | undefined): Promise<SignedIn> {
    const user = await this.accounts.createGuest(input.locale, input.timezone);
    await this.seeder.seed({ userId: user.id, locale: user.locale, timezone: user.timezone });
    const session = await this.sessions.issue(user.id, userAgent, user.expires_at);
    return { me: await this.accounts.me(user.id), session };
  }

  /**
   * Sends a sign-in link. The answer never depends on the address: any address gets a link (signing in
   * and signing up are the same action), and one that is being flooded is silently skipped.
   */
  async requestMagicLink(
    email: string,
    auth: AuthContext | undefined,
    acceptLanguage: string | undefined,
  ): Promise<void> {
    if ((await this.sql.recentTokenCount(email, MAGIC_LINK_TTL_MINUTES)) >= MAX_LINKS_PER_ADDRESS) return;

    const token = newToken();
    // A signed-in guest is asking to keep the data: remember who, so the link upgrades that account.
    const guestUserId = auth?.kind === 'guest' ? auth.userId : null;
    await this.sql.insertLoginToken(uuidv7(), email, hashToken(token), guestUserId, MAGIC_LINK_TTL_MINUTES);

    const locale =
      auth?.locale ?? (await this.sql.findMemberByEmail(email))?.locale ?? localeFromHeader(acceptLanguage);
    const url = magicLinkUrl(this.config.webOrigin, this.config.magicLinkPath, token);
    try {
      await this.mailer.send(magicLinkMail(email, url, locale));
    } catch (error) {
      // Failing loudly is safe here (it says nothing about the address) and it undoes the token.
      this.logger.error(`Could not send the sign-in link: ${(error as Error).message}`);
      throw new AppError(503, 'mail_unavailable', 'The sign-in e-mail could not be sent, try again');
    }
  }

  /**
   * Trades a link for a session, once. The link signs in the member with that address; if there is none,
   * it upgrades the guest who asked for it, or creates a new member.
   */
  async consume(
    input: MagicLinkConsumeRequestDto,
    auth: AuthContext | undefined,
    userAgent: string | undefined,
  ): Promise<SignedIn> {
    const token = await this.sql.consumeLoginToken(hashToken(input.token));
    if (!token)
      throw new AppError(410, 'link_invalid', 'This link is invalid, was already used or has expired');

    let user = await this.sql.findMemberByEmail(token.email);
    if (!user && token.guest_user_id) {
      const guest = await this.sql.findUser(token.guest_user_id);
      const displayName = guest && isDefaultGuestName(guest.display_name) ? nameFromEmail(token.email) : null;
      user = await this.sql.upgradeGuest(token.guest_user_id, token.email, displayName);
    }
    if (user) await this.db.actAs(user.id);
    else user = await this.accounts.createMember(token.email, input.locale ?? 'en', input.timezone ?? 'UTC');

    // The device moves to the new session; the one it came with (a guest's, usually) stops working.
    if (auth) await this.sessions.revoke(auth.sessionId);
    const session = await this.sessions.issue(user.id, userAgent, null);
    return { me: await this.accounts.me(user.id), session };
  }

  async logout(auth: AuthContext): Promise<void> {
    await this.sessions.revoke(auth.sessionId);
  }

  async deleteAccount(auth: AuthContext): Promise<void> {
    await this.sql.deleteUser(auth.userId);
  }
}

function localeFromHeader(acceptLanguage: string | undefined): Locale {
  return acceptLanguage?.trim().toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}
