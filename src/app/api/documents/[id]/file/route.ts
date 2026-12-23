import { db } from "@/server/db";
import { UserError } from "@/server/errors";
import { hasRole, requireUser } from "@/server/guard";
import { route } from "@/server/http";
import { storage } from "@/server/storage";

/** Files are never public: every download is authorised here. */
export const GET = route(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const doc = await db.document.findUnique({ where: { id: (await params).id } });
  const allowed = doc && (doc.ownerId === user.id || (doc.scope === "LIBRARY" && hasRole(user.role, "ADMIN")));
  if (!allowed) throw new UserError("We could not find that document.", 404);
  const bytes = await storage().get(doc.storageKey);
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": doc.mimeType, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.title)}`, "Cache-Control": "private, no-store", "Content-Security-Policy": "sandbox" },
  });
});
