// The site's Prisma client: one per process (the factory is in ./db-client).
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { createDb } from "./db-client";

// One client per process; dev hot reloads would otherwise open a new pool each time.
const globalForDb = globalThis as unknown as { db?: PrismaClient };
export const db = globalForDb.db ?? createDb();
if (process.env.NODE_ENV !== "production") globalForDb.db = db;
