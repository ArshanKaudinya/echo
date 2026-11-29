import "server-only";

/** Leaves five seconds of the 60 s `maxDuration` of the routes that call providers for saving what they got. */
const ROUTE_DEADLINE_MS = 55_000;

/** The moment by which a request's provider calls must have finished. */
export class Deadline {
  private constructor(private readonly endsAt: number) {}

  static after(ms: number): Deadline {
    return new Deadline(Date.now() + ms);
  }

  remainingMs(): number {
    return Math.max(0, this.endsAt - Date.now());
  }

  /** Aborts at the deadline, or after `capMs` if that comes first. */
  signal(capMs: number): AbortSignal {
    return AbortSignal.timeout(Math.min(capMs, this.remainingMs()));
  }
}

export const NO_DEADLINE = Deadline.after(Number.POSITIVE_INFINITY);

export function routeDeadline(): Deadline {
  return Deadline.after(ROUTE_DEADLINE_MS);
}
