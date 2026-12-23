import "server-only";
import { chunkText, type Chunk } from "@/lib/chunk";
import { Prisma } from "@/generated/prisma/client";
import { embed } from "./ai";
import { db } from "./db";

export interface Passage {
  id: string;
  content: string;
  heading: string | null;
  page: number | null;
  title: string;
  lessonId: string | null;
  documentId: string | null;
}

/** Replaces the indexed text of a lesson or document. */
export async function indexChunks(source: { lessonId: string } | { documentId: string }, chunks: Chunk[], userId: string | null = null) {
  let vectors: Awaited<ReturnType<typeof embed>> = null;
  try {
    vectors = await embed(chunks.map((c) => `${c.heading ?? ""}\n${c.content}`), "document", userId);
  } catch (e) {
    console.error("Embedding failed; content stays searchable by full text", e);
  }
  await db.$transaction(async (tx) => {
    await tx.contentChunk.deleteMany({ where: source });
    await tx.contentChunk.createMany({ data: chunks.map((c, ordinal) => ({ ...source, ordinal, content: c.content, heading: c.heading?.slice(0, 300), page: c.page })) });
    if (!vectors) return;
    const rows = await tx.contentChunk.findMany({ where: source, orderBy: { ordinal: "asc" }, select: { id: true } });
    for (const [i, row] of rows.entries())
      await tx.$executeRaw`UPDATE "ContentChunk" SET "embedding" = ${`[${vectors.vectors[i]!.join(",")}]`}::vector, "embeddedBy" = ${vectors.model} WHERE "id" = ${row.id}`;
  }, { timeout: 60_000 });
}

export const indexLesson = (lesson: { id: string; content: string }) => indexChunks({ lessonId: lesson.id }, chunkText(lesson.content));

const CANDIDATES = 20;
/** Reciprocal rank fusion constant */
const RRF_K = 60;

/**
 * Hybrid search. With a documentId, only that document and only if the user may read it.
 * Otherwise approved material for the curriculum: published lessons within the user's tier and approved library documents.
 */
export async function retrieve(q: { query: string; userId: string; tier: number; curriculumId?: string | null; documentId?: string | null; limit?: number }): Promise<Passage[]> {
  if (!q.documentId && !q.curriculumId) return [];
  const scope = q.documentId
    ? Prisma.sql`d."id" = ${q.documentId} AND (d."ownerId" = ${q.userId} OR (d."scope" = 'LIBRARY' AND d."status" = 'PUBLISHED'))`
    : Prisma.sql`(
        (l."status" = 'PUBLISHED' AND co."status" = 'PUBLISHED' AND co."curriculumId" = ${q.curriculumId} AND GREATEST(l."minTier", co."minTier") <= ${q.tier})
        OR (d."scope" = 'LIBRARY' AND d."status" = 'PUBLISHED' AND d."curriculumId" = ${q.curriculumId}))`;
  const from = Prisma.sql`FROM "ContentChunk" c
    LEFT JOIN "Lesson" l ON l."id" = c."lessonId" LEFT JOIN "Course" co ON co."id" = l."courseId"
    LEFT JOIN "Document" d ON d."id" = c."documentId"`;
  const columns = Prisma.sql`c."id", c."content", c."heading", c."page", c."lessonId", c."documentId", COALESCE(l."title", d."title") AS "title"`;

  // Any-term match ranked by coverage; requiring every word would fail on natural questions.
  const text = db.$queryRaw<Passage[]>`
    WITH query AS (SELECT replace(plainto_tsquery('english', ${q.query.slice(0, 1000)})::text, '&', '|')::tsquery AS tsq)
    SELECT ${columns} ${from}, query WHERE ${scope} AND c."search" @@ query.tsq
    ORDER BY ts_rank_cd(c."search", query.tsq, 1) DESC LIMIT ${CANDIDATES}`;
  const semantic = embed([q.query.slice(0, 2000)], "query", q.userId)
    .then((v) => v ? db.$queryRaw<Passage[]>`
      SELECT ${columns} ${from} WHERE ${scope} AND c."embeddedBy" = ${v.model}
      ORDER BY c."embedding" <=> ${`[${v.vectors[0]!.join(",")}]`}::vector LIMIT ${CANDIDATES}` : [])
    .catch((e) => { console.error("Semantic search unavailable", e); return [] as Passage[]; });

  const scores = new Map<string, { p: Passage; score: number }>();
  for (const list of await Promise.all([text, semantic]))
    list.forEach((p, rank) => {
      const s = scores.get(p.id) ?? { p, score: 0 };
      s.score += 1 / (RRF_K + rank);
      scores.set(p.id, s);
    });
  return [...scores.values()].sort((a, b) => b.score - a.score).slice(0, q.limit ?? 6).map((s) => s.p);
}
