import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Day } from '@ascend/domain';
import { ApiMutation, ApiProblems, ApiSession } from '../../common/api-docs';
import type { AuthContext } from '../../common/auth-context';
import { CurrentUser } from '../../common/auth-context';
import { DayParam, UuidParam } from '../../common/params';
import { LifeAreaDto, LifeAreaInputDto, LifeAreaPatchDto, ListLifeAreasQueryDto } from './dto/life-area.dto';
import { WheelAssessmentDto, WheelAssessmentInputDto, WheelAssessmentResultDto } from './dto/wheel.dto';
import { LifeAreasService } from './life-areas.service';
import { WheelService } from './wheel.service';

@ApiTags('life wheel')
@ApiSession()
@Controller('life-areas')
export class LifeAreasController {
  constructor(private readonly areas: LifeAreasService) {}

  @Get()
  @ApiOperation({ operationId: 'listLifeAreas', summary: 'Life areas in the order of the wheel' })
  @ApiOkResponse({ type: [LifeAreaDto] })
  list(@Query() query: ListLifeAreasQueryDto): Promise<LifeAreaDto[]> {
    return this.areas.list(query.includeArchived ?? false);
  }

  @Post()
  @ApiOperation({ operationId: 'createLifeArea', summary: 'Add an area at the end of the wheel' })
  @ApiMutation()
  @ApiProblems(409)
  @ApiCreatedResponse({ type: LifeAreaDto })
  create(@Body() input: LifeAreaInputDto): Promise<LifeAreaDto> {
    return this.areas.create(input);
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateLifeArea', summary: 'Rename, recolour or move an area' })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: LifeAreaDto })
  update(@Param('id', UuidParam) id: string, @Body() patch: LifeAreaPatchDto): Promise<LifeAreaDto> {
    return this.areas.update(id, patch);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'archiveLifeArea',
    summary: 'Take an area out of the wheel; its goals, habits and past scores stay',
  })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: LifeAreaDto })
  archive(@Param('id', UuidParam) id: string): Promise<LifeAreaDto> {
    return this.areas.setArchived(id, true);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({ operationId: 'restoreLifeArea', summary: 'Bring an archived area back, at the end' })
  @ApiMutation()
  @ApiProblems(404, 409)
  @ApiOkResponse({ type: LifeAreaDto })
  restore(@Param('id', UuidParam) id: string): Promise<LifeAreaDto> {
    return this.areas.setArchived(id, false);
  }
}

@ApiTags('life wheel')
@ApiSession()
@Controller('wheel-assessments')
export class WheelAssessmentsController {
  constructor(private readonly wheel: WheelService) {}

  @Get()
  @ApiOperation({ operationId: 'listWheelAssessments', summary: 'Assessments, newest first, with scores' })
  @ApiOkResponse({ type: [WheelAssessmentDto] })
  list(): Promise<WheelAssessmentDto[]> {
    return this.wheel.list();
  }

  @Put(':day')
  @ApiOperation({
    operationId: 'putWheelAssessment',
    summary: 'Set the assessment of a day: one score per active area',
    description: 'Idempotent by nature: it states the scores of the day. The XP is awarded once per day.',
  })
  @ApiParam({ name: 'day', format: 'date', example: '2026-11-30' })
  @ApiMutation()
  @ApiOkResponse({ type: WheelAssessmentResultDto })
  put(
    @CurrentUser() user: AuthContext,
    @Param('day', DayParam) day: Day,
    @Body() input: WheelAssessmentInputDto,
  ): Promise<WheelAssessmentResultDto> {
    return this.wheel.put(user, day, input);
  }
}
