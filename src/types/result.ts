/**
 * Explicit success/failure type returned by services.
 * Services return Result instead of throwing for expected failures
 * (not found, validation, unavailable), so UI and API layers handle them deliberately.
 */
export type Result<T, E = Error> = { ok: true; data: T } | { ok: false; error: E };

export const ok = <T>(data: T): Result<T, never> => ({ ok: true, data });

export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
