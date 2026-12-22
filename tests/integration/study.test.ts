import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { extract, sniffType } from "@/server/documents";
import { checkBadges, logActivity } from "@/server/progress";
import { storage } from "@/server/storage";
import { explainImage } from "@/server/study";
import { docx, scannedPdf } from "./files";
import { makeUser, subscribe } from "./helpers";

describe("file reading", () => {
  it("reads Word files", async () => {
    const file = await docx("Osmosis moves water across a membrane");
    const r = await extract(file, sniffType(file)!);
    expect(r.chunks[0]!.content).toContain("Osmosis moves water");
  });
  it("falls back to OCR for a scanned PDF", async () => {
    const r = await extract(scannedPdf("Photosynthesis needs light"), "application/pdf");
    expect(r.usedOcr).toBe(true);
    expect(r.chunks[0]!.content).toContain("Photosynthesis");
  });
});

describe("explaining a picture", () => {
  it("needs Premium and the learner's own file", async () => {
    const user = await makeUser();
    const doc = await db.document.create({ data: { ownerId: user.id, title: "Cell", mimeType: "image/png", sizeBytes: 1, sha256: "x", storageKey: `test/${user.id}.png`, processing: "READY" } });
    await storage().put(doc.storageKey, new Uint8Array(createCanvas(50, 50).toBuffer("image/png")), "image/png");
    await expect(explainImage(user.id, doc.id)).rejects.toThrow();
    await subscribe(user.id, "premium");
    expect((await explainImage(user.id, doc.id)).kind).toBe("NOTES");
    const other = await makeUser();
    await subscribe(other.id, "premium");
    await expect(explainImage(other.id, doc.id)).rejects.toThrow("Choose a picture you have uploaded");
  });
});

describe("weekly challenges", () => {
  it("award points once a week, and only when the target is met", async () => {
    const user = await makeUser();
    const points = () => db.pointEvent.findMany({ where: { userId: user.id, kind: "challenge" } });
    await logActivity(user.id, { questions: 39 });
    await checkBadges(user.id);
    expect(await points()).toHaveLength(0);
    await logActivity(user.id, { questions: 1 });
    await checkBadges(user.id);
    await checkBadges(user.id);
    expect(await points()).toHaveLength(1);
  });
});
