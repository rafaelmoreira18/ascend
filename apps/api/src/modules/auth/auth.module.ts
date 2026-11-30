import { Module } from '@nestjs/common';
import { DemoModule } from '../demo/demo.module';
import { HabitsModule } from '../habits/habits.module';
import { LifeModule } from '../life/life.module';
import { MailModule } from '../mail/mail.module';
import { XpModule } from '../xp/xp.module';
import { AccountService } from './account.service';
import { AuthController, MeController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthSql } from './auth.sql';
import { GuestPurgeService } from './guest-purge.service';
import { SessionService } from './session.service';

@Module({
  imports: [HabitsModule, LifeModule, XpModule, MailModule, DemoModule],
  controllers: [AuthController, MeController],
  providers: [AuthSql, SessionService, AccountService, AuthService, GuestPurgeService],
  exports: [SessionService, GuestPurgeService],
})
export class AuthModule {}
