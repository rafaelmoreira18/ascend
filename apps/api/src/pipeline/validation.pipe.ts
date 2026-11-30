import type { ValidationError } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import type { FieldErrors } from '../common/app-error';
import { validationFailed } from '../common/app-error';

function collect(errors: ValidationError[], prefix: string, into: FieldErrors): void {
  for (const error of errors) {
    const path = prefix ? `${prefix}.${error.property}` : error.property;
    if (error.constraints) into[path] = Object.keys(error.constraints);
    if (error.children?.length) collect(error.children, path, into);
  }
}

/**
 * Bodies and queries are validated against their DTO: unknown properties are rejected, so a typo in the
 * client fails loudly, and the answer names each field with the rules it broke.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => {
      const fields: FieldErrors = {};
      collect(errors, '', fields);
      return validationFailed(fields);
    },
  });
}
