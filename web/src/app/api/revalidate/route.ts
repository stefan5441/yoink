// Called by the scraper after each run: POST with "Authorization: Bearer <REVALIDATE_TOKEN>".
import { revalidateTag } from "next/cache";
import { hasBearerToken } from "@/lib/bearer";
import { JOBS_TAG } from "@/lib/jobs";

export async function POST(request: Request) {
  const token = process.env.REVALIDATE_TOKEN;
  if (!token) return Response.json({ error: "REVALIDATE_TOKEN is not set" }, { status: 500 });
  if (!hasBearerToken(request.headers.get("authorization"), token)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  // Stale-while-revalidate: the next visit gets the old page once while fresh data loads.
  revalidateTag(JOBS_TAG, "max");
  return Response.json({ revalidated: true });
}
