import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { TodayDto, TodayQueryDto } from './today.dto';
import { TodayService } from './today.service';

@ApiTags('today')
@ApiSession()
@Controller('today')
export class TodayController {
  constructor(private readonly today: TodayService) {}

  @Get()
  @ApiOperation({ operationId: 'getToday', summary: 'Everything the first screen needs, in one request' })
  @ApiProblems(422)
  @ApiOkResponse({ type: TodayDto })
  get(@CurrentUser() user: AuthContext, @Query() query: TodayQueryDto): Promise<TodayDto> {
    return this.today.get(user, query.day);
  }
}
