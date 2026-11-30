import type { PipeTransform } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Day } from '@ascend/domain';
import { isDay } from '@ascend/domain';
import { notFound, validationFailed } from './app-error';
import { isUuid } from './ids';

/** An id that is not a UUID cannot name anything: answer as for a row that does not exist. */
@Injectable()
export class UuidParam implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isUuid(value)) throw notFound('Resource');
    return value.toLowerCase();
  }
}

@Injectable()
export class DayParam implements PipeTransform<string, Day> {
  transform(value: string): Day {
    if (!isDay(value)) throw validationFailed({ day: ['isDay'] }, 'day must be an ISO date (YYYY-MM-DD)');
    return value;
  }
}
