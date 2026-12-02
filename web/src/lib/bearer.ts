import { createHash, timingSafeEqual } from "node:crypto";

/** True when `authorization` is exactly "Bearer <token>". Compared in constant time. */
export function hasBearerToken(authorization: string | null, token: string): boolean {
  if (!token || !authorization?.startsWith("Bearer ")) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(authorization.slice("Bearer ".length)), digest(token));
}
