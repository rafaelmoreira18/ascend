import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Day } from '@ascend/domain';
import { ApiMutation, ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { DayParam, UuidParam } from '../../common/params';
import { HabitInputDto, HabitPatchDto } from './dto/habit-input.dto';
import { HabitLogInputDto, ListHabitsQueryDto } from './dto/habit-log.dto';
import { HabitDayDto, HabitDto, HabitTemplateDto } from './dto/habit.dto';
import { HabitLogsService } from './habit-logs.service';
import { HabitsService } from './habits.service';

@ApiTags('habits')
@ApiSession()
@Controller('habits')
export class HabitsController {
  constructor(
    private readonly habits: HabitsService,
    private readonly logs: HabitLogsService,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listHabits', summary: 'Habits in position order, with their streaks' })
  @ApiOkResponse({ type: [HabitDto] })
  list(@CurrentUser() user: AuthContext, @Query() query: ListHabitsQueryDto): Promise<HabitDto[]> {
    return this.habits.list(user, query.includeArchived ?? false);
  }

  @Post()
  @ApiOperation({ operationId: 'createHabit', summary: 'Create a habit that starts today' })
  @ApiMutation()
  @ApiCreatedResponse({ type: HabitDto })
  create(@CurrentUser() user: AuthContext, @Body() input: HabitInputDto): Promise<HabitDto> {
    return this.habits.create(user, input);
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateHabit', summary: 'Change a habit; its kind is fixed' })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: HabitDto })
  update(
    @CurrentUser() user: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body() patch: HabitPatchDto,
  ): Promise<HabitDto> {
    return this.habits.update(user, id, patch);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'archiveHabit',
    summary: 'Take a habit out of the day without losing its history',
  })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: HabitDto })
  archive(@CurrentUser() user: AuthContext, @Param('id', UuidParam) id: string): Promise<HabitDto> {
    return this.habits.setArchived(user, id, true);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({ operationId: 'restoreHabit', summary: 'Bring an archived habit back' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: HabitDto })
  restore(@CurrentUser() user: AuthContext, @Param('id', UuidParam) id: string): Promise<HabitDto> {
    return this.habits.setArchived(user, id, false);
  }

  @Put(':id/logs/:day')
  @ApiOperation({
    operationId: 'putHabitLog',
    summary: 'Set what happened with a habit on a day',
    description:
      'Idempotent by nature: it states the result, not a change. Answers with the day and with what moved ' +
      'because of it (streak, XP, level, perfect day).',
  })
  @ApiParam({ name: 'day', format: 'date', example: '2026-11-30' })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: HabitDayDto })
  putLog(
    @CurrentUser() user: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('day', DayParam) day: Day,
    @Body() input: HabitLogInputDto,
  ): Promise<HabitDayDto> {
    return this.logs.put(user, id, day, input);
  }
}

@ApiTags('habits')
@ApiSession()
@Controller('habit-templates')
export class HabitTemplatesController {
  constructor(private readonly habits: HabitsService) {}

  @Get()
  @ApiOperation({ operationId: 'listHabitTemplates', summary: 'The catalog of habit templates' })
  @ApiOkResponse({ type: [HabitTemplateDto] })
  list(): Promise<HabitTemplateDto[]> {
    return this.habits.templates();
  }
}
