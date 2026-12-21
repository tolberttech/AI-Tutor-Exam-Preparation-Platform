import { requireUser } from "@/server/guard";
import { route } from "@/server/http";
import { exportUser } from "@/server/privacy";
import { rateLimit } from "@/server/rate-limit";

export const GET = route(async () => {
  const user = await requireUser();
  await rateLimit(`export:${user.id}`, 3, 3600);
  return new Response(JSON.stringify(await exportUser(user.id), null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="my-data.json"', "Cache-Control": "no-store" } });
});
