import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiSchema, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiProblems } from '../../common/api-docs';
import { Public } from '../../common/auth-context';
import { Db } from '../../database/db.service';

@ApiSchema({ name: 'Health' })
export class HealthDto {
  @ApiProperty({ enum: ['ok'] })
  status: 'ok';
}

@ApiTags('ops')
@Controller('health')
export class HealthController {
  constructor(private readonly db: Db) {}

  /**
   * For load balancers: answers 200 only while the database is reachable. Origin verification lets this
   * route through from loopback (`HEALTH_PATH` in `pipeline/origin.middleware.ts`): keep the two in step.
   */
  @Get()
  @Public()
  @SkipThrottle()
  @ApiOperation({ operationId: 'getHealth', summary: 'Liveness: the API is up and reaches the database' })
  @ApiProblems(500)
  @ApiOkResponse({ type: HealthDto })
  async get(): Promise<HealthDto> {
    await this.db.query('SELECT 1');
    return { status: 'ok' };
  }
}
