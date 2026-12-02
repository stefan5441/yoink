import { describe, expect, it, vi } from "vitest";
import { revalidateSite } from "./revalidate.js";

const env = { SITE_URL: "https://yoink-jobs.netlify.app/", REVALIDATE_TOKEN: "secret" };

describe("revalidateSite", () => {
  it("POSTs with the bearer token and returns null on success", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await revalidateSite(env, fetchFn)).toBeNull();
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://yoink-jobs.netlify.app/api/revalidate");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
  });

  it("warns on a non-2xx status", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 401 }));
    expect(await revalidateSite(env, fetchFn)).toMatch(/HTTP 401/);
  });

  it("warns instead of throwing on a network error", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(await revalidateSite(env, fetchFn)).toMatch(/ECONNREFUSED/);
  });

  it.each([{ SITE_URL: env.SITE_URL }, { REVALIDATE_TOKEN: "secret" }, { SITE_URL: " ", REVALIDATE_TOKEN: "secret" }])(
    "skips without fetching when env is missing: %o",
    async (partial) => {
      const fetchFn = vi.fn();
      expect(await revalidateSite(partial, fetchFn)).toMatch(/skipped/);
      expect(fetchFn).not.toHaveBeenCalled();
    },
  );
});
