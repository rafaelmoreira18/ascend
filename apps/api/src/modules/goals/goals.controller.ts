import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiMutation, ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { UuidParam } from '../../common/params';
import {
  GoalDetailDto,
  GoalDto,
  GoalInputDto,
  GoalPatchDto,
  GoalResultDto,
  ListGoalsQueryDto,
} from './dto/goal.dto';
import { TaskDoneInputDto, TaskDto, TaskInputDto, TaskPatchDto, TaskResultDto } from './dto/task.dto';
import { GoalsService } from './goals.service';
import { TasksService } from './tasks.service';

@ApiTags('goals')
@ApiSession()
@Controller('goals')
export class GoalsController {
  constructor(
    private readonly goals: GoalsService,
    private readonly tasks: TasksService,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listGoals', summary: 'Goals with progress and counts, in position order' })
  @ApiProblems(422)
  @ApiOkResponse({ type: [GoalDto] })
  list(@CurrentUser() user: AuthContext, @Query() query: ListGoalsQueryDto): Promise<GoalDto[]> {
    return this.goals.list(user, query.status);
  }

  @Post()
  @ApiOperation({ operationId: 'createGoal', summary: 'Create a goal with its result and purpose' })
  @ApiMutation()
  @ApiCreatedResponse({ type: GoalDetailDto })
  create(@CurrentUser() user: AuthContext, @Body() input: GoalInputDto): Promise<GoalDetailDto> {
    return this.goals.create(user, input);
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getGoal', summary: 'A goal with its tasks and linked habits' })
  @ApiProblems(404)
  @ApiOkResponse({ type: GoalDetailDto })
  get(@CurrentUser() user: AuthContext, @Param('id', UuidParam) id: string): Promise<GoalDetailDto> {
    return this.goals.get(user, id);
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateGoal', summary: 'Change a goal' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: GoalDetailDto })
  update(
    @CurrentUser() user: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body() patch: GoalPatchDto,
  ): Promise<GoalDetailDto> {
    return this.goals.update(user, id, patch);
  }

  @Post(':id/achieve')
  @HttpCode(200)
  @ApiOperation({ operationId: 'achieveGoal', summary: 'Mark an active goal as achieved; awards its XP' })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: GoalResultDto })
  achieve(@CurrentUser() user: AuthContext, @Param('id', UuidParam) id: string): Promise<GoalResultDto> {
    return this.goals.transition(user, id, 'achieve');
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiOperation({ operationId: 'archiveGoal', summary: 'Put an active goal away without achieving it' })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: GoalResultDto })
  archive(@CurrentUser() user: AuthContext, @Param('id', UuidParam) id: string): Promise<GoalResultDto> {
    return this.goals.transition(user, id, 'archive');
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'reopenGoal',
    summary: 'Make an achieved or archived goal active again; takes back the XP of an achievement',
  })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: GoalResultDto })
  reopen(@CurrentUser() user: AuthContext, @Param('id', UuidParam) id: string): Promise<GoalResultDto> {
    return this.goals.transition(user, id, 'reopen');
  }

  @Post(':id/tasks')
  @ApiOperation({ operationId: 'createTask', summary: 'Add a task at the end of the goal' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiCreatedResponse({ type: TaskDto })
  createTask(@Param('id', UuidParam) id: string, @Body() input: TaskInputDto): Promise<TaskDto> {
    return this.tasks.create(id, input);
  }
}

@ApiTags('goals')
@ApiSession()
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Patch(':id')
  @ApiOperation({ operationId: 'updateTask', summary: 'Rename, reschedule or move a task' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: TaskDto })
  update(@Param('id', UuidParam) id: string, @Body() patch: TaskPatchDto): Promise<TaskDto> {
    return this.tasks.update(id, patch);
  }

  @Post(':id/done')
  @HttpCode(200)
  @ApiOperation({ operationId: 'completeTask', summary: 'Check a task; awards its XP once' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: TaskResultDto })
  done(
    @CurrentUser() user: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body() input: TaskDoneInputDto,
  ): Promise<TaskResultDto> {
    return this.tasks.done(user, id, input.day);
  }

  @Post(':id/undone')
  @HttpCode(200)
  @ApiOperation({ operationId: 'reopenTask', summary: 'Uncheck a task; removes its XP' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiOkResponse({ type: TaskResultDto })
  undone(@Param('id', UuidParam) id: string): Promise<TaskResultDto> {
    return this.tasks.undone(id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteTask', summary: 'Delete a task' })
  @ApiMutation()
  @ApiProblems(404)
  @ApiNoContentResponse()
  async remove(@Param('id', UuidParam) id: string): Promise<void> {
    await this.tasks.remove(id);
  }
}
