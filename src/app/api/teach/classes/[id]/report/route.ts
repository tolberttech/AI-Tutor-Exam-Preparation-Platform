import { requireUser } from "@/server/guard";
import { route } from "@/server/http";
import { classReport } from "@/server/reports";

/** Quotes every cell, and defuses text a spreadsheet would run as a formula. */
const cell = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@\t\r])/, "'$1")}"`;

export const GET = route(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { room, students } = await classReport(await requireUser("TEACHER"), (await params).id);
  const rows = [["Student", "Email", ...room.assignments.map((a) => a.title), "Average %"], ...students.map((s) => [s.name, s.email, ...s.cells.map((c) => c.percent), s.average])];
  return new Response("\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="class-report.csv"', "Cache-Control": "no-store" } });
});
