// Transient LLM errors: the API couldn't be reached, timed out, or was
// overloaded (5xx). In the detail stage these don't count as a detail attempt;
// the job stays PENDING for the next run (design.md, step 12).

type ErrorLike = {
  name?: unknown;
  message?: unknown;
  statusCode?: unknown;
  isRetryable?: unknown;
  cause?: unknown;
  lastError?: unknown;
  errors?: unknown;
};

const MESSAGES = /Cannot connect to API|overloaded|timed out|\btimeout\b/i;

function isTransientOne(e: ErrorLike): boolean {
  if (e.name === "AI_APICallError" && e.isRetryable === true) return true; // network errors, 408/409/429/5xx
  if (typeof e.statusCode === "number" && (e.statusCode === 408 || e.statusCode === 429 || e.statusCode >= 500)) return true;
  if (e.name === "TimeoutError") return true;
  return typeof e.message === "string" && MESSAGES.test(e.message);
}

/** Whether an LLM call's error (or anything in its cause chain, incl. the AI SDK's RetryError) is transient. */
export function isTransientLlmError(err: unknown): boolean {
  const queue: unknown[] = [err];
  const seen = new Set<unknown>();
  while (queue.length) {
    const e = queue.shift();
    if (!e || typeof e !== "object" || seen.has(e)) continue;
    seen.add(e);
    const el = e as ErrorLike;
    if (isTransientOne(el)) return true;
    queue.push(el.cause, el.lastError, ...(Array.isArray(el.errors) ? el.errors : []));
  }
  return false;
}

/** An LLM call failed for a transient reason; the job isn't to blame. */
export class LlmUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`LLM unavailable: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "LlmUnavailableError";
  }
}
