import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { UuidParam } from '../../common/params';
import { InsightsGoalDto } from './dto/goals.dto';
import { InsightsHabitDto } from './dto/habit-insights.dto';
import { InsightsHeatmapDto } from './dto/heatmap.dto';
import { HeatmapQueryDto, PeriodQueryDto } from './dto/insights-query.dto';
import { InsightsOverviewDto } from './dto/overview.dto';
import { InsightsWheelDto } from './dto/wheel.dto';
import { InsightsService } from './insights.service';

@ApiTags('insights')
@ApiSession()
@Controller('insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('overview')
  @ApiOperation({
    operationId: 'getInsightsOverview',
    summary: 'Completion and its trend, streaks, perfect days, XP per day, best and weakest habits',
  })
  @ApiProblems(422)
  @ApiOkResponse({ type: InsightsOverviewDto })
  overview(@CurrentUser() user: AuthContext, @Query() query: PeriodQueryDto): Promise<InsightsOverviewDto> {
    return this.insights.overview(user, query.days);
  }

  @Get('heatmap')
  @ApiOperation({
    operationId: 'getInsightsHeatmap',
    summary: 'One value per day: share of scheduled habits done, and XP',
  })
  @ApiProblems(422)
  @ApiOkResponse({ type: InsightsHeatmapDto })
  heatmap(@CurrentUser() user: AuthContext, @Query() query: HeatmapQueryDto): Promise<InsightsHeatmapDto> {
    return this.insights.heatmap(user, query.year);
  }

  @Get('wheel')
  @ApiOperation({
    operationId: 'getInsightsWheel',
    summary: 'Life Wheel assessments over time, next to the effort each area received in the period',
  })
  @ApiProblems(422)
  @ApiOkResponse({ type: InsightsWheelDto })
  wheel(@CurrentUser() user: AuthContext, @Query() query: PeriodQueryDto): Promise<InsightsWheelDto> {
    return this.insights.wheel(user, query.days);
  }

  @Get('goals')
  @ApiOperation({
    operationId: 'getInsightsGoals',
    summary: 'Active goals with their progress and their pace against the target date',
  })
  @ApiOkResponse({ type: [InsightsGoalDto] })
  goals(@CurrentUser() user: AuthContext): Promise<InsightsGoalDto[]> {
    return this.insights.goals(user);
  }

  @Get('habits/:id')
  @ApiOperation({
    operationId: 'getInsightsHabit',
    summary: 'One habit in depth: history, streaks, completion by weekday, values',
  })
  @ApiProblems(404, 422)
  @ApiOkResponse({ type: InsightsHabitDto })
  habit(
    @CurrentUser() user: AuthContext,
    @Param('id', UuidParam) id: string,
    @Query() query: PeriodQueryDto,
  ): Promise<InsightsHabitDto> {
    return this.insights.habit(user, id, query.days);
  }
}
