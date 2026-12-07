import { describe, expect, it } from "vitest";
import { isTransientLlmError } from "./llm-errors.js";

const apiError = (over: Record<string, unknown>) => Object.assign(new Error(String(over.message ?? "api error")), { name: "AI_APICallError", ...over });

describe("isTransientLlmError", () => {
  it("matches unreachable, timed-out and overloaded APIs", () => {
    expect(isTransientLlmError(apiError({ message: "Cannot connect to API: other side closed", isRetryable: true }))).toBe(true);
    expect(isTransientLlmError(apiError({ message: "Overloaded", statusCode: 529, isRetryable: true }))).toBe(true);
    expect(isTransientLlmError(apiError({ message: "Internal server error", statusCode: 500 }))).toBe(true);
    expect(isTransientLlmError(apiError({ message: "Rate limited", statusCode: 429 }))).toBe(true);
    expect(isTransientLlmError(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }))).toBe(true);
  });

  it("looks inside the AI SDK's RetryError", () => {
    const last = apiError({ message: "Overloaded", statusCode: 529, isRetryable: true });
    const retry = Object.assign(new Error("Failed after 3 attempts. Last error: Overloaded"), { name: "AI_RetryError", lastError: last, errors: [last] });
    expect(isTransientLlmError(retry)).toBe(true);
  });

  it("doesn't match errors that are the job's or the config's fault", () => {
    expect(isTransientLlmError(apiError({ message: "prompt is too long", statusCode: 400, isRetryable: false }))).toBe(false);
    expect(isTransientLlmError(apiError({ message: "invalid x-api-key", statusCode: 401, isRetryable: false }))).toBe(false);
    expect(isTransientLlmError(Object.assign(new Error("No object generated: response did not match schema."), { name: "AI_NoObjectGeneratedError" }))).toBe(false);
    expect(isTransientLlmError(new Error("LLM_MODEL is not set"))).toBe(false);
  });
});
