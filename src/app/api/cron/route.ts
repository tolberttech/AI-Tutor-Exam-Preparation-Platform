import { createHash, timingSafeEqual } from "node:crypto";
import { runJobs } from "@/server/jobs";

export const maxDuration = 300;
const digest = (s: string) => createHash("sha256").update(s).digest();

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runJobs());
}
