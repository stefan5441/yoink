// Resilience for the daily run: retry transient database errors (timeouts,
// dropped connections, Neon waking up) with backoff, and run one company or
// job at a time so its failure never stops the rest of the run.

import { log } from "./config.js";

/** Prisma error codes for an unreachable, timed-out or closed connection. */
const PRISMA_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "P2028", "P2037"]);
/** Node socket and DNS error codes. */
const NODE_CODES = new Set(["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "EPIPE", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH"]);
/** Postgres SQLSTATEs outside class 08: admin shutdown, cannot connect now (Neon starting), too many connections. */
const SQLSTATES = new Set(["57P01", "57P03", "53300"]);
/** Driver adapter error kinds (@prisma/adapter-pg) for connection problems. */
const ADAPTER_KINDS = new Set(["DatabaseNotReachable", "SocketTimeout", "ConnectionClosed", "TooManyConnections"]);
const MESSAGES = /Connection terminated|timeout exceeded when trying to connect|Server has closed the connection|Can't reach database server/i;

type ErrorLike = { code?: unknown; kind?: unknown; message?: unknown; cause?: unknown; meta?: { driverAdapterError?: unknown } };

function isTransientOne(e: ErrorLike): boolean {
  const code = typeof e.code === "string" ? e.code : "";
  if (PRISMA_CODES.has(code) || NODE_CODES.has(code) || SQLSTATES.has(code) || /^08[0-9A-Z]{3}$/.test(code)) return true;
  if (typeof e.kind === "string" && ADAPTER_KINDS.has(e.kind)) return true;
  return typeof e.message === "string" && MESSAGES.test(e.message);
}

/** Whether an error (or anything in its cause chain) is a transient database connection error. */
export function isTransientDbError(err: unknown): boolean {
  const queue: unknown[] = [err];
  const seen = new Set<unknown>();
  while (queue.length) {
    const e = queue.shift();
    if (!e || typeof e !== "object" || seen.has(e)) continue;
    seen.add(e);
    const el = e as ErrorLike;
    if (isTransientOne(el)) return true;
    queue.push(el.cause, el.meta?.driverAdapterError);
  }
  return false;
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err)).split("\n")[0];

export type RetryOptions = {
  /** Retries after the first attempt. */
  retries?: number;
  /** First wait; doubles on each retry (1s, 2s, 4s). */
  baseMs?: number;
  sleep?: (ms: number) => Promise<void>;
  isRetryable?: (err: unknown) => boolean;
  /** Called before each retry; true skips the retry and resolves with undefined (e.g. the write already landed). */
  beforeRetry?: () => Promise<boolean>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Defaults for every withRetry call; tests make sleep instant here. */
export const retryDefaults: { sleep: (ms: number) => Promise<void> } = { sleep: defaultSleep };

/** Runs fn, retrying transient database errors with exponential backoff. Rethrows the last error. */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const { retries = 3, baseMs = 1000, sleep = retryDefaults.sleep, isRetryable = isTransientDbError } = opts;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      const wait = baseMs * 2 ** attempt;
      log(`    db retry ${attempt + 1}/${retries} in ${wait / 1000}s after: ${errorMessage(err)}`);
      await sleep(wait);
      if (opts.beforeRetry && (await opts.beforeRetry())) return undefined as T;
    }
  }
}

export type Isolated<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Runs one unit of work (a company, a job) so its failure never stops the run:
 * on an error it logs it and calls onFailure (to record the failure), whose
 * own error is logged too. Never throws.
 */
export async function runIsolated<T>(
  label: string,
  work: () => Promise<T>,
  onFailure?: (error: string) => Promise<void> | void,
): Promise<Isolated<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (err) {
    const error = errorMessage(err);
    log(`  FAILED ${label}: ${error}`);
    if (onFailure) {
      try {
        await onFailure(error);
      } catch (recordErr) {
        log(`  couldn't record the failure of ${label}: ${errorMessage(recordErr)}`);
      }
    }
    return { ok: false, error };
  }
}
