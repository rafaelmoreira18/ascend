import { isDay, isValidTimeZone } from '@ascend/domain';
import type { ValidationOptions } from 'class-validator';
import { ValidateBy } from 'class-validator';

/** A real calendar date written as YYYY-MM-DD. */
export function IsDay(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isDay',
      validator: {
        validate: (value) => isDay(value),
        defaultMessage: () => '$property must be an ISO date (YYYY-MM-DD)',
      },
    },
    options,
  );
}

/** An IANA time zone name this runtime knows, such as `America/Sao_Paulo`. */
export function IsTimeZone(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isTimeZone',
      validator: {
        validate: (value) => isValidTimeZone(value),
        defaultMessage: () => '$property must be an IANA time zone',
      },
    },
    options,
  );
}
