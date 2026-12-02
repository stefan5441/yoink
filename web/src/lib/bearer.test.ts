import { describe, expect, it } from "vitest";
import { hasBearerToken } from "./bearer";

describe("hasBearerToken", () => {
  it("accepts the exact token", () => {
    expect(hasBearerToken("Bearer s3cret", "s3cret")).toBe(true);
  });

  it("rejects a missing header, another scheme or a wrong token", () => {
    expect(hasBearerToken(null, "s3cret")).toBe(false);
    expect(hasBearerToken("s3cret", "s3cret")).toBe(false);
    expect(hasBearerToken("Basic s3cret", "s3cret")).toBe(false);
    expect(hasBearerToken("Bearer s3cre", "s3cret")).toBe(false);
  });

  it("never accepts anything when no token is configured", () => {
    expect(hasBearerToken("Bearer ", "")).toBe(false);
  });
});
