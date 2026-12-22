import "server-only";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import type { DocumentScope } from "@/generated/prisma/enums";
import { chunkText, type Chunk } from "@/lib/chunk";
import { db } from "./db";
import { consume, getEntitlement } from "./entitlements";
import { LimitError, UserError } from "./errors";
import { indexChunks } from "./retrieval";
import { storage } from "./storage";

export const MAX_UPLOAD_MB = Math.min(15, Number(process.env.MAX_UPLOAD_MB) || 15);
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** Scanned pages read per document. OCR takes seconds a page, so this bounds a background job. */
const MAX_OCR_PAGES = 30;

/** Decides the type from the bytes. The browser's claimed type and the file name are not trusted. */
export function sniffType(b: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (ascii(0, 5) === "%PDF-") return "application/pdf";
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b[0] === 0x50 && b[1] === 0x4b && Buffer.from(b).includes("word/document.xml")) return DOCX;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(b);
    // Control characters mean a binary format we do not recognise
    if (!/[\u0000-\u0008\u000e-\u001f]/.test(text) && text.trim()) return "text/plain";
  } catch { /* not UTF-8 */ }
  return null;
}

export async function createDocument(ownerId: string, input: { file: File; title?: string; scope: DocumentScope; curriculumId?: string; rightsNote?: string }) {
  const { file, scope } = input;
  if (!file.size) throw new UserError("Choose a file to upload.");
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new UserError(`Files can be up to ${MAX_UPLOAD_MB} MB.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffType(bytes);
  if (!mimeType) throw new UserError("Upload a PDF, Word (.docx), text, PNG, JPG or WebP file.");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (await db.document.findFirst({ where: { ownerId, sha256, scope } })) throw new UserError("You have already uploaded this file.");

  let refund: (() => Promise<void>) | null = null;
  if (scope === "PERSONAL") {
    const { limits } = await getEntitlement(ownerId);
    const used = (await db.document.aggregate({ where: { ownerId, scope }, _sum: { sizeBytes: true } }))._sum.sizeBytes ?? 0;
    if (limits.uploadsPerMonth > 0 && used + file.size > limits.storageMb * 1024 * 1024) throw new LimitError(`Your plan stores up to ${limits.storageMb} MB. Delete a document to make room.`);
    refund = await consume(ownerId, "uploads");
  }
  try {
    const storageKey = `${scope.toLowerCase()}/${ownerId}/${randomUUID()}`;
    await storage().put(storageKey, bytes, mimeType);
    const title = input.title?.trim() || path.parse(file.name).name.slice(0, 200) || "Untitled";
    return await db.document.create({ data: { ownerId, scope, title, mimeType, sizeBytes: file.size, sha256, storageKey, curriculumId: input.curriculumId, rightsNote: input.rightsNote } });
  } catch (e) {
    await refund?.();
    throw e;
  }
}

async function ocr(images: Uint8Array[]): Promise<string[]> {
  const { createWorker } = await import("tesseract.js");
  const langPath = path.join(process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int");
  const worker = await createWorker("eng", 1, { langPath, cacheMethod: "none", gzip: true });
  try {
    const out: string[] = [];
    for (const image of images) out.push((await worker.recognize(Buffer.from(image))).data.text);
    return out;
  } finally {
    await worker.terminate();
  }
}

export async function extract(bytes: Uint8Array, mimeType: string): Promise<{ chunks: Chunk[]; pages: number | null; usedOcr: boolean }> {
  if (mimeType === "application/pdf") {
    const { extractText, getDocumentProxy, renderPageAsImage } = await import("unpdf");
    const pdf = await getDocumentProxy(bytes.slice());
    const { text, totalPages } = await extractText(pdf, { mergePages: false });
    const blank = text.flatMap((t, i) => (t.trim().length < 20 ? [i] : [])).slice(0, MAX_OCR_PAGES);
    if (blank.length) {
      const images: Uint8Array[] = [];
      for (const i of blank) images.push(new Uint8Array(await renderPageAsImage(bytes.slice(), i + 1, { canvasImport: () => import("@napi-rs/canvas"), scale: 2 })));
      (await ocr(images)).forEach((t, n) => { text[blank[n]!] = t; });
    }
    return { chunks: text.flatMap((t, i) => chunkText(t, i + 1)), pages: totalPages, usedOcr: blank.length > 0 };
  }
  if (mimeType === DOCX) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.default.extractRawText({ buffer: Buffer.from(bytes) });
    return { chunks: chunkText(value), pages: null, usedOcr: false };
  }
  if (mimeType.startsWith("image/")) return { chunks: chunkText((await ocr([bytes]))[0]!, 1), pages: 1, usedOcr: true };
  return { chunks: chunkText(new TextDecoder().decode(bytes)), pages: null, usedOcr: false };
}

/** Safe to call repeatedly; the claim stops two workers processing the same file. */
export async function processDocument(id: string) {
  const { count } = await db.document.updateMany({ where: { id, processing: { in: ["PENDING", "FAILED"] } }, data: { processing: "PROCESSING", error: null } });
  if (!count) return;
  try {
    const doc = await db.document.findUniqueOrThrow({ where: { id } });
    const { chunks, pages, usedOcr } = await extract(await storage().get(doc.storageKey), doc.mimeType);
    // A diagram may hold no words and still be worth explaining, so pictures are kept either way.
    if (!chunks.length && !doc.mimeType.startsWith("image/")) throw new UserError("No readable text was found. If this is a photo or scan, try a clearer one.");
    if (chunks.length) await indexChunks({ documentId: id }, chunks, doc.ownerId);
    await db.document.update({ where: { id }, data: { processing: "READY", pageCount: pages, usedOcr } });
  } catch (e) {
    if (!(e instanceof UserError)) console.error("Document processing failed", id, e);
    await db.document.updateMany({ where: { id }, data: { processing: "FAILED", error: e instanceof UserError ? e.message : "We could not read this file. It may be damaged or password-protected." } });
  }
}

export async function deleteDocument(where: { id: string; ownerId?: string }) {
  const doc = await db.document.findFirst({ where });
  if (!doc) throw new UserError("We could not find that document.", 404);
  await db.document.delete({ where: { id: doc.id } });
  await storage().delete(doc.storageKey).catch((e) => console.error("Orphaned file", doc.storageKey, e));
}

export async function documentText(documentId: string, maxChars = 60_000) {
  const chunks = await db.contentChunk.findMany({ where: { documentId }, orderBy: { ordinal: "asc" }, select: { content: true } });
  const text = chunks.map((c) => c.content).join("\n\n");
  return { text: text.slice(0, maxChars), truncated: text.length > maxChars };
}
