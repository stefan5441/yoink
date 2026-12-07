// The Prisma client (generated into src/generated/prisma by `pnpm db:generate`).

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";

export * from "./generated/prisma/client.js";

export function createDb(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set (see .env.example)");
  // pg treats sslmode=require as verify-full today and warns that this will change; say verify-full explicitly.
  const url = connectionString.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, "$1verify-full");
  // node-postgres ignores connect_timeout in the URL; without this it waits for the OS TCP timeout.
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, connectionTimeoutMillis: 15_000 }) });
}
