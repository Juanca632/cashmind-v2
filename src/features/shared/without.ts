/** The errors of a form without the one of the field that I am changing. */
export function without<Errors extends object>(errors: Errors, field: keyof Errors): Errors {
  const rest = { ...errors };
  delete rest[field];
  return rest;
}
