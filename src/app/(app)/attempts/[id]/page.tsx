import { notFound } from "next/navigation";
import { AttemptReview } from "@/components/attempt-review";
import { Md } from "@/components/markdown";
import { TestRunner } from "@/components/test-runner";
import { OriginBadge } from "@/components/ui/display";
import { describeAnswer, type Option } from "@/lib/questions";
import { loadAttempt, toClientItems } from "@/server/attempts";
import { getEntitlement } from "@/server/entitlements";
import { UserError } from "@/server/errors";
import { requirePage } from "@/server/guard";

export const metadata = { title: "Test" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const attempt = await loadAttempt(user.id, (await params).id).catch((e) => { if (e instanceof UserError) notFound(); throw e; });
  if (attempt.status !== "IN_PROGRESS") return <AttemptReview attempt={attempt} viewer="student" tier={(await getEntitlement(user.id)).tier} />;
  return (
    <TestRunner
      attemptId={attempt.id} title={attempt.title} instructions={attempt.exam?.instructions || undefined}
      // eslint-disable-next-line react-hooks/purity -- a request-time server component; the countdown must start from the server's clock
      remainingMs={attempt.deadlineAt ? Math.max(0, attempt.deadlineAt.getTime() - Date.now()) : null}
      items={toClientItems(attempt).map((i, n) => {
        const raw = attempt.items[n]!, q = raw.question;
        return {
          id: i.id, type: i.type, marks: i.marks, flagged: i.flagged, response: i.response, stem: <Md>{i.stem}</Md>, badge: <OriginBadge origin={i.origin} year={i.year} paper={i.paper} />,
          options: i.options.map((o) => ({ id: o.id, node: <Md>{o.text}</Md> })),
          checked: i.locked ? { ok: true as const, awarded: raw.awarded ?? 0, max: raw.maxMarks, answer: describeAnswer({ ...q, options: q.options as unknown as Option[] }), explanation: q.explanation } : null,
        };
      })}
    />
  );
}
