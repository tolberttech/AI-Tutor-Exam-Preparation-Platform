import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createDocument, extract, processDocument, sniffType } from "@/server/documents";
import { createStudyAid } from "@/server/study";
import { makeUser, subscribe } from "./helpers";

/** A minimal one-page PDF containing real text. */
function pdf(text: string) {
  const stream = `BT /F1 18 Tf 40 700 Td (${text}) Tj ET`;
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${stream.length}>>stream\n${stream}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let out = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return p; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}
function scan(text: string) {
  const c = createCanvas(900, 200); const g = c.getContext("2d");
  g.fillStyle = "white"; g.fillRect(0, 0, 900, 200); g.fillStyle = "black"; g.font = "48px sans-serif"; g.fillText(text, 30, 110);
  return new Uint8Array(c.toBuffer("image/png"));
}

describe("documents", () => {
  it("identifies files by content, not by name", () => {
    expect(sniffType(pdf("x"))).toBe("application/pdf");
    expect(sniffType(new TextEncoder().encode("plain notes"))).toBe("text/plain");
    expect(sniffType(new Uint8Array([0x4d, 0x5a, 0, 1, 2]))).toBeNull();
  });
  it("extracts PDF text with page numbers", async () => {
    const r = await extract(pdf("Photosynthesis makes glucose in green leaves"), "application/pdf");
    expect(r).toMatchObject({ pages: 1, usedOcr: false, chunks: [{ page: 1 }] });
    expect(r.chunks[0]!.content).toContain("Photosynthesis makes glucose");
  });
  it("reads scanned images with OCR", async () => {
    const r = await extract(scan("The nucleus controls the cell"), "image/png");
    expect(r.usedOcr).toBe(true);
    expect(r.chunks[0]!.content.toLowerCase()).toContain("nucleus controls");
  });
  it("uploads, indexes, and builds study aids within plan limits", async () => {
    const u = await makeUser();
    const file = () => new File([`Unique notes ${u.id}. Mitochondria release energy.`], "notes.txt");
    await expect(createDocument(u.id, { file: file(), scope: "PERSONAL" })).rejects.toThrow(/does not include/);
    await subscribe(u.id, "premium");
    const doc = await createDocument(u.id, { file: file(), scope: "PERSONAL" });
    await expect(createDocument(u.id, { file: file(), scope: "PERSONAL" })).rejects.toThrow(/already uploaded/);
    await processDocument(doc.id);
    expect((await db.document.findUniqueOrThrow({ where: { id: doc.id } })).processing).toBe("READY");
    for (const kind of ["SUMMARY", "FLASHCARDS", "QUIZ"] as const) expect((await createStudyAid(u.id, { kind, documentId: doc.id })).kind).toBe(kind);
  });
  it("reports unreadable files instead of leaving them stuck", async () => {
    const u = await makeUser(); await subscribe(u.id, "premium");
    const doc = await createDocument(u.id, { file: new File(["%PDF-1.4 broken " + u.id], "x.pdf"), scope: "PERSONAL" });
    await processDocument(doc.id);
    expect(await db.document.findUniqueOrThrow({ where: { id: doc.id } })).toMatchObject({ processing: "FAILED", error: expect.stringMatching(/could not read/) });
  });
});
