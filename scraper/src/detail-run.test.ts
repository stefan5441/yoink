import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Company } from "./config.js";
import type { PrismaClient } from "./db.js";
import { retryDefaults } from "./db-retry.js";
import type { AdFetcher } from "./detail-fetch.js";
import { runDetailStage, type CompanyContext } from "./detail-run.js";

const classification = {
  category: "backend",
  seniority: "mid",
  workMode: "hybrid",
  location: { cities: ["Ljubljana"], countries: ["SI"] },
  listedLocationParsed: null,
  summary: "Builds things.",
};
const { classifyJob } = vi.hoisted(() => ({ classifyJob: vi.fn() }));
vi.mock("./detail-classify.js", () => ({ CLASSIFIER_VERSION: 1, classifyJob }));

const timeout = () => Object.assign(new Error("Operation has timed out"), { code: "P1008" });
const company: Company = { slug: "acme", name: "Acme", careersUrl: "https://acme.si/careers", enabled: true, maxPages: 20, pagination: {} };
const contexts = new Map<number, CompanyContext>([[1, { company, listPage: null }]]);
const job = (id: number) => ({
  id,
  companyId: 1,
  title: `Job ${id}`,
  url: `https://acme.si/jobs/${id}`,
  listedLocation: null,
  detailAttempts: 0,
  detailStatus: "PENDING",
});

function fakes(opts: { findMany?: () => Promise<unknown>; update?: (args: { where: { id: number }; data: Record<string, unknown> }) => Promise<unknown>; fetch?: (url: string) => Promise<unknown> }) {
  const update = vi.fn(opts.update ?? (async () => ({})));
  const db = { job: { findMany: vi.fn(opts.findMany ?? (async () => [job(1), job(2)])), update } } as unknown as PrismaClient;
  const fetcher = { fetch: vi.fn(opts.fetch ?? (async () => ({ text: "ad text", source: "page" }))) } as unknown as AdFetcher;
  return { db, fetcher, update };
}

beforeEach(() => {
  retryDefaults.sleep = async () => {};
  classifyJob.mockReset();
  classifyJob.mockResolvedValue(classification);
});

describe("runDetailStage", () => {
  it("goes on when saving a classified job times out, without counting an attempt", async () => {
    const { db, fetcher, update } = fakes({
      update: async ({ where }) => {
        if (where.id === 1) throw timeout();
        return {};
      },
    });
    const counts = await runDetailStage(db, fetcher, contexts);
    expect(counts.get(1)).toEqual({ done: 1, failed: 1 });
    expect(update.mock.calls.filter(([a]) => a.where.id === 1)).toHaveLength(4); // 1 try + 3 retries
    expect(update.mock.calls.some(([a]) => "detailAttempts" in a.data)).toBe(false);
    expect(update.mock.calls.some(([a]) => a.where.id === 2 && a.data.detailStatus === "DONE")).toBe(true);
  });

  it("goes on when a fetch fails and recording the failure times out too", async () => {
    const { db, fetcher, update } = fakes({
      fetch: async (url) => {
        if (url.endsWith("/1")) throw new Error("net::ERR_CONNECTION_RESET");
        return { text: "ad text", source: "page" };
      },
      update: async ({ where }) => {
        if (where.id === 1) throw timeout();
        return {};
      },
    });
    const counts = await runDetailStage(db, fetcher, contexts);
    expect(counts.get(1)).toEqual({ done: 1, failed: 1 });
    expect(update.mock.calls.find(([a]) => a.where.id === 1)?.[0].data).toEqual({ detailAttempts: 1, detailStatus: "PENDING" });
    expect(update.mock.calls.some(([a]) => a.where.id === 2 && a.data.detailStatus === "DONE")).toBe(true);
  });

  it("doesn't count an attempt when the LLM is unreachable; the job stays pending", async () => {
    const down = Object.assign(new Error("Cannot connect to API: other side closed"), { name: "AI_APICallError", isRetryable: true });
    classifyJob.mockRejectedValueOnce(down);
    const { db, fetcher, update } = fakes({});
    const counts = await runDetailStage(db, fetcher, contexts);
    expect(counts.get(1)).toEqual({ done: 1, failed: 1 });
    expect(update.mock.calls.some(([a]) => a.where.id === 1)).toBe(false);
    expect(update.mock.calls.some(([a]) => a.where.id === 2 && a.data.detailStatus === "DONE")).toBe(true);
  });

  it("still counts an attempt for a non-transient LLM error", async () => {
    classifyJob.mockRejectedValueOnce(Object.assign(new Error("No object generated"), { name: "AI_NoObjectGeneratedError" }));
    const { db, fetcher, update } = fakes({});
    await runDetailStage(db, fetcher, contexts);
    expect(update.mock.calls.find(([a]) => a.where.id === 1)?.[0].data).toEqual({ detailAttempts: 1, detailStatus: "PENDING" });
  });

  it("skips the stage when its jobs can't be loaded", async () => {
    const { db, fetcher } = fakes({ findMany: async () => Promise.reject(timeout()) });
    const counts = await runDetailStage(db, fetcher, contexts);
    expect(counts.get(1)).toEqual({ done: 0, failed: 0 });
    expect(fetcher.fetch).not.toHaveBeenCalled();
  });
});
