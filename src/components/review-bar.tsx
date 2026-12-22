import { archiveContent, submitForReview } from "@/actions/teach";
import type { ContentStatus } from "@/generated/prisma/enums";
import { ActionButton } from "./action-form";
import { Notice, StatusBadge } from "./ui/display";

/** Where a piece of content is on its way to students, and the next step. */
export function ReviewBar({ id, kind, status, note, hint }: { id: string; kind: "course" | "lesson" | "question" | "exam" | "document"; status: ContentStatus; note: string | null; hint?: string }) {
  const draft = status === "DRAFT" || status === "REJECTED";
  return (
    <div className="mb-6 space-y-3"><div className="flex flex-wrap items-center gap-3"><StatusBadge status={status} />{draft && <ActionButton action={submitForReview} values={{ id, kind }} size="sm" busy="Sending…">Send for review</ActionButton>}{status !== "ARCHIVED" && <ActionButton action={archiveContent} values={{ id, kind }} size="sm" variant="ghost" confirm={kind === "document" ? "Delete this document?" : "Archive this? Students will no longer see it."}>{kind === "document" ? "Delete" : "Archive"}</ActionButton>}</div>
      <p className="text-sm text-muted-foreground">{status === "PUBLISHED" ? "Students can see this. Changes by a teacher go back to review." : status === "IN_REVIEW" ? "An administrator is checking this. Students cannot see it yet." : draft ? hint ?? "Only you can see this. Save your changes, then send it for review." : "Students cannot see this."}</p>
      {note && <Notice tone="bad"><b>Reviewer’s note:</b> {note}</Notice>}</div>
  );
}
