import { Body, Controller, Delete, Get, Headers, HttpCode, Patch, Post, Res } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiMutation, ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser, OptionalUser, Public } from '../../common/auth-context';
import { DemoThrottle, MagicLinkThrottle } from '../../pipeline/throttling';
import { AccountService } from './account.service';
import { AuthService } from './auth.service';
import {
  AcceptedDto,
  DemoRequestDto,
  MagicLinkConsumeRequestDto,
  MagicLinkRequestDto,
  MeDto,
  MeUpdateDto,
} from './dto/auth.dto';
import { SessionService } from './session.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('demo')
  @Public()
  @DemoThrottle()
  @ApiOperation({
    operationId: 'createDemo',
    summary: 'Create a guest account seeded with 90 days of data and sign in',
    description: 'The account is isolated from every other visitor and is purged after 24 hours.',
  })
  @ApiMutation()
  @ApiProblems(429)
  @ApiCreatedResponse({ type: MeDto, description: 'Sets the session cookie' })
  async demo(
    @Body() input: DemoRequestDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeDto> {
    const { me, session } = await this.auth.demo(input, userAgent);
    this.sessions.setCookie(response, session);
    return me;
  }

  @Post('magic-link')
  @Public()
  @MagicLinkThrottle()
  @HttpCode(202)
  @ApiOperation({
    operationId: 'requestMagicLink',
    summary: 'E-mail a sign-in link',
    description:
      'Always answers 202, whatever the address. When a signed-in guest asks, consuming the link turns ' +
      'that guest into a member and keeps the data.',
  })
  @ApiMutation()
  @ApiProblems(429, 503)
  @ApiAcceptedResponse({ type: AcceptedDto })
  async magicLink(
    @Body() input: MagicLinkRequestDto,
    @OptionalUser() user: AuthContext | undefined,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<AcceptedDto> {
    await this.auth.requestMagicLink(input.email, user, acceptLanguage);
    return {};
  }

  @Post('magic-link/consume')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    operationId: 'consumeMagicLink',
    summary: 'Trade the token of a sign-in link for a session',
  })
  @ApiMutation()
  @ApiProblems(410)
  @ApiOkResponse({ type: MeDto, description: 'Sets the session cookie' })
  async consume(
    @Body() input: MagicLinkConsumeRequestDto,
    @OptionalUser() user: AuthContext | undefined,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MeDto> {
    const { me, session } = await this.auth.consume(input, user, userAgent);
    this.sessions.setCookie(response, session);
    return me;
  }

  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ operationId: 'logout', summary: 'End the session of this device' })
  @ApiSession()
  @ApiMutation()
  @ApiNoContentResponse()
  async logout(
    @CurrentUser() user: AuthContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(user);
    this.sessions.clearCookie(response);
  }
}

@ApiTags('auth')
@ApiSession()
@Controller('me')
export class MeController {
  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'getMe', summary: 'The signed-in user, with level and XP' })
  @ApiOkResponse({ type: MeDto })
  get(@CurrentUser() user: AuthContext): Promise<MeDto> {
    return this.accounts.me(user.userId);
  }

  @Patch()
  @ApiOperation({ operationId: 'updateMe', summary: 'Change profile and preferences' })
  @ApiMutation()
  @ApiOkResponse({ type: MeDto })
  update(@CurrentUser() user: AuthContext, @Body() changes: MeUpdateDto): Promise<MeDto> {
    return this.accounts.update(user.userId, changes);
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteMe', summary: 'Delete the account and all of its data' })
  @ApiMutation()
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AuthContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.deleteAccount(user);
    this.sessions.clearCookie(response);
  }
}
