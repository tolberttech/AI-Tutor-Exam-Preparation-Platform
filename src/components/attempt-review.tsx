import Link from "next/link";
import { beginPractice, requestMarking } from "@/actions/student";
import { markAnswer } from "@/actions/teach";
import type { MarkSource } from "@/generated/prisma/enums";
import { describeAnswer, isAnswered, isWritten, TRUE_FALSE_OPTIONS, type Option, type Response, type RubricPoint } from "@/lib/questions";
import { formatDateTime, pct, plural } from "@/lib/utils";
import type { LoadedAttempt } from "@/server/attempts";
import type { MarkFeedback } from "@/server/marking";
import { ActionButton, ActionForm, Submit } from "./action-form";
import { Md } from "./markdown";
import { Button } from "./ui/button";
import { Badge, Card, Meter, Notice, OriginBadge } from "./ui/display";
import { Field, Input, Textarea } from "./ui/form";

const SOURCE: Record<MarkSource, React.ReactNode> = { NONE: <Badge tone="marker">Waiting for marking</Badge>, AUTO: null, AI_ESTIMATE: <Badge tone="marker">AI estimate, not official</Badge>, TEACHER: <Badge tone="good">Marked by your teacher</Badge> };

export function AttemptReview({ attempt, viewer, tier }: { attempt: LoadedAttempt; viewer: "student" | "teacher"; tier: number }) {
  const markedOut = attempt.maxScore - attempt.pendingMarks;
  const percent = markedOut > 0 ? pct(attempt.score, markedOut) : null;
  // Classmates may still be working, so answers stay closed until the class deadline.
  const held = viewer === "student" && attempt.assignment && attempt.assignment.dueAt > new Date();
  const estimated = attempt.items.some((i) => i.markedBy === "AI_ESTIMATE");
  const topics = Map.groupBy(attempt.items.filter((i) => i.question.topic && i.markedBy !== "NONE"), (i) => i.question.topic!.id);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="exercise-page ruled rounded-xl border bg-card py-6 pr-5">
        <p className="text-sm leading-8 text-muted-foreground">{attempt.curriculum.subject.name}, {attempt.curriculum.board.name}{attempt.submittedAt && ` · ${formatDateTime(attempt.submittedAt)}`}</p>
        <h1 className="text-2xl leading-8">{attempt.title}</h1>
        <p className="mt-6 font-display text-5xl font-extrabold text-redpen">{attempt.score}<span className="text-3xl">/{markedOut || attempt.maxScore}</span>{percent !== null && <span className="ml-4 font-sans text-xl font-semibold text-foreground">{percent}%</span>}</p>
        <p className="mt-3 text-sm text-muted-foreground">{estimated ? "Includes AI-estimated marks. An examiner may mark differently." : "This is a practice score, not an official result."}</p>
      </header>

      {attempt.pendingMarks > 0 && viewer === "student" && (
        <Card><h2 className="text-lg">{plural(attempt.pendingMarks, "mark")} still to be marked</h2><p className="mt-1 text-muted-foreground">Your written answers need marking against the scheme.{attempt.assignment && " Your teacher can mark them, or you can ask for an AI estimate now."}</p>
          <div className="mt-3">{tier >= 2 ? <ActionButton action={requestMarking} values={{ id: attempt.id }} busy="Marking your answers…">Mark with AI</ActionButton> : <Button asChild variant="secondary"><Link href="/billing">AI marking is part of Premium</Link></Button>}</div></Card>
      )}
      {topics.size > 1 && <Card><h2 className="mb-3 text-lg">By topic</h2><ul className="space-y-3">{[...topics].map(([id, list]) => { const got = list.reduce((s, i) => s + (i.awarded ?? 0), 0), max = list.reduce((s, i) => s + i.maxMarks, 0); return <li key={id}><div className="flex justify-between gap-3"><span>{list[0]!.question.topic!.title}</span><span className="text-sm">{got}/{max}</span></div><Meter className="mt-1.5" label={list[0]!.question.topic!.title} value={pct(got, max)} tone={got / max < 0.5 ? "redpen" : "tick"} /></li>; })}</ul></Card>}
      {held && <Notice>Answers and explanations open after the class deadline, {formatDateTime(attempt.assignment!.dueAt)}.</Notice>}

      <ol className="space-y-4">
        {attempt.items.map((i, n) => {
          const q = i.question, response = i.response as Response | null, options = q.type === "TRUE_FALSE" ? TRUE_FALSE_OPTIONS : (q.options as unknown as Option[]);
          const feedback = i.feedback as (Partial<MarkFeedback> & { teacherComment?: string }) | null;
          const right = i.awarded === i.maxMarks, written = isWritten(q.type);
          const given = response?.choice?.length ? response.choice.map((c) => options.find((o) => o.id === c)?.text ?? c).join("; ") : response?.text;
          return (
            <li key={i.id} className="rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg">Question {n + 1}</h2><div className="flex flex-wrap items-center gap-2">{SOURCE[i.markedBy]}<OriginBadge origin={q.origin} year={q.year} paper={q.paper} />{i.markedBy !== "NONE" && <span className={`font-display text-xl font-extrabold ${right ? "text-tick" : "text-redpen"}`}>{right ? "✓" : "✗"} {i.awarded}/{i.maxMarks}</span>}</div></div>
              <div className="mt-2"><Md>{q.stem}</Md></div>
              <div className="mt-4 rounded-lg bg-muted px-4 py-3"><p className="text-sm font-semibold">{viewer === "student" ? "Your answer" : "Student’s answer"}</p>{isAnswered(response) ? (written ? <p className="whitespace-pre-wrap">{given}</p> : <Md>{given!}</Md>) : <p className="text-muted-foreground">No answer</p>}</div>
              {!held && !written && !right && <div className="mt-3 flex gap-1.5"><b>Answer:</b><Md>{describeAnswer({ ...q, options })}</Md></div>}
              {!held && q.explanation && <div className="mt-3"><Md>{q.explanation}</Md></div>}
              {feedback?.points && <ul className="mt-4 space-y-2 border-t pt-3">{feedback.points.map((p, k) => <li key={k} className="flex gap-3"><b className={p.awarded > 0 ? "text-tick" : "text-redpen"}>{p.awarded > 0 ? "✓" : "✗"} {p.awarded}/{p.max}</b><span><span className="font-semibold">{p.point}</span><span className="block text-muted-foreground">{p.comment}</span></span></li>)}</ul>}
              {feedback?.summary && <p className="mt-3">{feedback.summary}</p>}
              {([["Correct these", feedback?.errors], ["To gain more marks", feedback?.improvements]] as const).map(([t, list]) => list && list.length > 0 && <div key={t} className="mt-3"><p className="font-semibold">{t}</p><ul className="list-disc pl-5">{list.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
              {feedback?.teacherComment && <Notice tone="good" className="mt-3"><b>Teacher’s comment:</b> {feedback.teacherComment}</Notice>}
              {written && !held && (i.markedBy !== "NONE" || viewer === "teacher") && (feedback?.modelAnswer || q.modelAnswer) && <details className="mt-3"><summary className="font-semibold text-primary">Model answer</summary><div className="mt-2"><Md>{(q.modelAnswer || feedback?.modelAnswer)!}</Md></div></details>}
              {viewer === "teacher" && written && (
                <div className="mt-4 border-t pt-4">
                  <p className="text-sm font-semibold">Marking scheme</p><ul className="mb-3 list-disc pl-5 text-sm">{(q.rubric as unknown as RubricPoint[]).map((r) => <li key={r.point}>{r.point} ({r.marks})</li>)}</ul>
                  <ActionForm action={markAnswer} className="grid items-end gap-3 sm:grid-cols-[7rem_1fr_auto]"><input type="hidden" name="itemId" value={i.id} /><input type="hidden" name="attemptId" value={attempt.id} /><Field label={`Marks / ${i.maxMarks}`}>{(id) => <Input id={id} name="awarded" type="number" min={0} max={i.maxMarks} step={0.5} defaultValue={i.awarded ?? ""} required />}</Field><Field label="Comment">{(id) => <Textarea id={id} name="comment" rows={1} className="min-h-11" defaultValue={feedback?.teacherComment} />}</Field><Submit>Save mark</Submit></ActionForm>
                </div>
              )}
              {viewer === "student" && !held && !right && i.markedBy !== "NONE" && <div className="mt-4 flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link href={`/tutor?subject=${attempt.curriculumId}&ask=${encodeURIComponent(`Help me understand this question. I got it wrong.\n\n${q.stem.slice(0, 900)}\n\nMy answer: ${(given ?? "none").slice(0, 600)}`)}`}>Ask the tutor about this</Link></Button>{q.topicId && <ActionButton size="sm" variant="ghost" action={beginPractice} values={{ curriculumId: attempt.curriculumId, topicId: q.topicId, count: "5" }} busy="Preparing…">Practise {q.topic!.title}</ActionButton>}</div>}
            </li>
          );
        })}
      </ol>
      {viewer === "student" && <div className="flex flex-wrap gap-2"><Button asChild><Link href="/progress">See my progress</Link></Button><Button asChild variant="outline"><Link href={attempt.assignment ? `/classes/${attempt.assignment.classroomId}` : attempt.timed ? "/exams" : "/practice"}>{attempt.assignment ? "Back to class" : attempt.timed ? "More exams" : "Practise again"}</Link></Button></div>}
    </div>
  );
}
