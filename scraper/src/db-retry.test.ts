import { describe, expect, it, vi } from "vitest";
import { isTransientDbError, runIsolated, withRetry } from "./db-retry.js";

const coded = (code: string, message = "boom") => Object.assign(new Error(message), { code });
const noSleep = async () => {};

describe("isTransientDbError", () => {
  it("matches connection errors however they're wrapped", () => {
    expect(isTransientDbError(coded("P1008", "Operation has timed out"))).toBe(true);
    expect(isTransientDbError(coded("P1001"))).toBe(true);
    expect(isTransientDbError(new Error("query failed", { cause: coded("ETIMEDOUT") }))).toBe(true);
    expect(isTransientDbError(Object.assign(new Error("x"), { meta: { driverAdapterError: { cause: { kind: "SocketTimeout" } } } }))).toBe(true);
    expect(isTransientDbError(new Error("Connection terminated unexpectedly"))).toBe(true);
    expect(isTransientDbError(coded("57P03", "the database system is starting up"))).toBe(true);
    expect(isTransientDbError(coded("08006"))).toBe(true);
  });

  it("doesn't match other errors", () => {
    expect(isTransientDbError(coded("P2002", "Unique constraint failed"))).toBe(false);
    expect(isTransientDbError(new TypeError("x is undefined"))).toBe(false);
    expect(isTransientDbError(new Error("Cannot connect to API: other side closed"))).toBe(false);
    expect(isTransientDbError(undefined)).toBe(false);
  });

  it("survives a cyclic cause chain", () => {
    const e = new Error("a") as Error & { cause?: unknown };
    e.cause = e;
    expect(isTransientDbError(e)).toBe(false);
  });
});

describe("withRetry", () => {
  it("retries transient errors with doubling backoff", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn().mockRejectedValueOnce(coded("ETIMEDOUT")).mockRejectedValueOnce(coded("P1017")).mockResolvedValue("ok");
    await expect(withRetry(fn, { sleep })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([1000, 2000]);
  });

  it("gives up after 3 retries and rethrows the last error", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const fn = vi.fn().mockRejectedValue(coded("ETIMEDOUT", "last"));
    await expect(withRetry(fn, { sleep })).rejects.toThrow("last");
    expect(fn).toHaveBeenCalledTimes(4);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([1000, 2000, 4000]);
  });

  it("doesn't retry other errors", async () => {
    const fn = vi.fn().mockRejectedValue(coded("P2002"));
    await expect(withRetry(fn, { sleep: noSleep })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("stops retrying when beforeRetry says the write already landed", async () => {
    const fn = vi.fn().mockRejectedValue(coded("ETIMEDOUT"));
    await expect(withRetry(fn, { sleep: noSleep, beforeRetry: async () => true })).resolves.toBeUndefined();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("runIsolated", () => {
  it("returns the value", async () => {
    expect(await runIsolated("x", async () => 42)).toEqual({ ok: true, value: 42 });
  });

  it("reports a failure instead of throwing, and records it", async () => {
    const onFailure = vi.fn();
    const out = await runIsolated("x", async () => {
      throw new Error("page broke");
    }, onFailure);
    expect(out).toEqual({ ok: false, error: "page broke" });
    expect(onFailure).toHaveBeenCalledWith("page broke");
  });

  it("doesn't throw when recording the failure fails too", async () => {
    const out = await runIsolated(
      "x",
      async () => {
        throw coded("ETIMEDOUT");
      },
      async () => {
        throw coded("ETIMEDOUT", "still down");
      },
    );
    expect(out.ok).toBe(false);
  });
});
