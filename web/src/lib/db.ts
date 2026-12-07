// The Prisma client (generated into src/generated/prisma from the shared prisma/schema.prisma).
import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function createDb(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set (see .env.example)");
  // pg treats sslmode=require as verify-full today and warns that this will change; say verify-full explicitly.
  const url = connectionString.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, "$1verify-full");
  // node-postgres ignores connect_timeout in the URL; without this it waits for the OS TCP timeout.
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, connectionTimeoutMillis: 15_000 }) });
}

// One client per process; dev hot reloads would otherwise open a new pool each time.
const globalForDb = globalThis as unknown as { db?: PrismaClient };
export const db = globalForDb.db ?? createDb();
if (process.env.NODE_ENV !== "production") globalForDb.db = db;
