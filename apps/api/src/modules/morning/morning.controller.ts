import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Day } from '@ascend/domain';
import { ApiMutation, ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { DayParam } from '../../common/params';
import { MorningSessionDto, MorningSessionInputDto, MorningSessionResultDto } from './morning.dto';
import { MorningService } from './morning.service';

@ApiTags('morning')
@ApiSession()
@Controller('morning-sessions')
export class MorningController {
  constructor(private readonly morning: MorningService) {}

  @Get(':day')
  @ApiOperation({
    operationId: 'getMorningSession',
    summary: 'The morning session of a day',
    description: 'A day without a session answers with an empty one, not with 404.',
  })
  @ApiParam({ name: 'day', format: 'date', example: '2026-11-30' })
  @ApiProblems(422)
  @ApiOkResponse({ type: MorningSessionDto })
  get(@CurrentUser() user: AuthContext, @Param('day', DayParam) day: Day): Promise<MorningSessionDto> {
    return this.morning.get(user, day);
  }

  @Put(':day')
  @ApiOperation({
    operationId: 'putMorningSession',
    summary: 'Save the morning session of a day, and finish it',
    description:
      'Fields that are not sent keep their value. `completed: true` awards the session XP and marks the ' +
      '`morning` habit done for that day; repeating it changes nothing.',
  })
  @ApiParam({ name: 'day', format: 'date', example: '2026-11-30' })
  @ApiMutation()
  @ApiOkResponse({ type: MorningSessionResultDto })
  put(
    @CurrentUser() user: AuthContext,
    @Param('day', DayParam) day: Day,
    @Body() input: MorningSessionInputDto,
  ): Promise<MorningSessionResultDto> {
    return this.morning.put(user, day, input);
  }
}
