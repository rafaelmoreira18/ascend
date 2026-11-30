/** Problem `fields`: property path to the stable names of the rules it broke. */
export type FieldErrors = Record<string, string[]>;

/**
 * An error the client is meant to understand. `code` is stable and is what the web translates;
 * `detail` is for developers.
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    detail?: string,
    readonly fields?: FieldErrors,
  ) {
    super(detail ?? code);
  }

  get detail(): string | undefined {
    return this.message === this.code ? undefined : this.message;
  }
}

export const unauthenticated = (detail = 'Sign in to continue') =>
  new AppError(401, 'unauthenticated', detail);
export const forbidden = (detail?: string) => new AppError(403, 'forbidden', detail);
export const notFound = (what: string) => new AppError(404, 'not_found', `${what} not found`);
export const conflict = (code: string, detail?: string) => new AppError(409, code, detail);

export function validationFailed(fields: FieldErrors, detail?: string): AppError {
  const summary = Object.entries(fields)
    .map(([field, rules]) => `${field}: ${rules.join(', ')}`)
    .join('; ');
  return new AppError(422, 'validation_failed', detail ?? summary, fields);
}
