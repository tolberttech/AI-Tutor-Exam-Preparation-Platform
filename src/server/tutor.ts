import "server-only";
import { streamAi } from "./ai";
import { formatSources, tutorSystem } from "./ai/prompts";
import type { AiMessage } from "./ai/types";
import { db } from "./db";
import { consume, getEntitlement } from "./entitlements";
import { UserError } from "./errors";
import type { CurrentUser } from "./guard";
import { logActivity } from "./progress";
import { rateLimit } from "./rate-limit";
import { retrieve } from "./retrieval";

export interface SourceRef { n: number; title: string; page: number | null; href: string | null }

/** Turns of history sent to the model. Older context is carried by the student's stored results instead. */
const HISTORY = 12;

export async function openChat(user: CurrentUser, input: { sessionId?: string; curriculumId?: string; documentId?: string }) {
  if (input.sessionId) {
    const s = await db.chatSession.findFirst({ where: { id: input.sessionId, userId: user.id } });
    if (!s) throw new UserError("We could not find that conversation.", 404);
    return s;
  }
  if (input.documentId && !(await db.document.findFirst({ where: { id: input.documentId, OR: [{ ownerId: user.id }, { scope: "LIBRARY", status: "PUBLISHED" }] } })))
    throw new UserError("We could not find that document.", 404);
  return db.chatSession.create({ data: { userId: user.id, curriculumId: input.curriculumId, documentId: input.documentId } });
}

export async function* tutorReply(user: CurrentUser, sessionId: string, message: string, signal: AbortSignal): AsyncGenerator<string, SourceRef[]> {
  await rateLimit(`tutor:${user.id}`, 12, 60);
  const exam = await db.attempt.findFirst({ where: { userId: user.id, timed: true, status: "IN_PROGRESS", deadlineAt: { gt: new Date() } } });
  if (exam) throw new UserError(`The tutor is off while “${exam.title}” is running. Submit it first, then we can go through it together.`, 403);

  const session = await db.chatSession.findFirstOrThrow({
    where: { id: sessionId, userId: user.id },
    include: { document: true, curriculum: { include: { subject: true, board: true, level: true, topics: { orderBy: { order: "asc" } } } } },
  });
  const refund = await consume(user.id, "tutor");
  let saved = false;
  try {
    const c = session.curriculum;
    const ent = await getEntitlement(user.id);
    const [history, mastery, passages, country] = await Promise.all([
      db.chatMessage.findMany({ where: { sessionId }, orderBy: { createdAt: "desc" }, take: HISTORY }),
      c ? db.topicMastery.findMany({ where: { userId: user.id, answered: { gte: 3 }, topic: { curriculumId: c.id } }, include: { topic: true }, orderBy: { mastery: "asc" } }) : [],
      retrieve({ query: message, userId: user.id, tier: ent.tier, curriculumId: session.curriculumId, documentId: session.documentId }),
      user.countryCode ? db.country.findUnique({ where: { code: user.countryCode } }) : null,
    ]);
    const past: AiMessage[] = history.reverse().map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
    if (past[0]?.role === "assistant") past.shift();

    const gen = streamAi({
      userId: user.id, feature: "tutor", tier: "fast", maxTokens: 4000,
      system: tutorSystem({
        name: user.name.split(" ")[0]!, level: c?.level.name ?? "secondary school", country: country?.name ?? "not given",
        board: c ? `${c.board.examName} (${c.board.name})` : "general study", subject: c?.subject.name ?? "any school subject",
        syllabusVerified: c?.verified ?? false, topics: c?.topics.filter((t) => !t.parentId).map((t) => t.title) ?? [],
        weak: mastery.filter((m) => m.mastery < 0.4).slice(0, 4).map((m) => m.topic.title),
        strong: mastery.filter((m) => m.mastery >= 0.65).slice(-3).map((m) => m.topic.title),
        documentTitle: session.document?.title,
      }),
      messages: [...past, { role: "user", content: passages.length ? `${formatSources(passages)}\n\n${message}` : message }],
    }, undefined, signal);

    let text = "";
    let step = await gen.next();
    while (!step.done) {
      text += step.value;
      yield step.value;
      step = await gen.next();
    }
    // Show only sources the reply actually cites.
    const cited = new Set([...text.matchAll(/\[(\d{1,2})\]/g)].map((m) => Number(m[1])));
    const sources = passages.flatMap((p, i): SourceRef[] => (cited.has(i + 1) ? [{ n: i + 1, title: p.title, page: p.page, href: p.lessonId ? `/lessons/${p.lessonId}` : null }] : []));
    await db.$transaction([
      db.chatMessage.create({ data: { sessionId, role: "user", content: message } }),
      db.chatMessage.create({ data: { sessionId, role: "assistant", content: text, sources: sources as object[], createdAt: new Date(Date.now() + 1) } }),
      db.chatSession.update({ where: { id: sessionId }, data: { updatedAt: new Date(), ...(history.length === 0 && { title: message.slice(0, 70) }) } }),
    ]);
    saved = true;
    await logActivity(user.id, { seconds: 60 });
    return sources;
  } finally {
    // Provider failure costs the student nothing. A student who disconnects mid-reply has still used it.
    if (!saved && !signal.aborted) await refund();
  }
}
