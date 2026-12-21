export interface Chunk { content: string; heading: string | null; page: number | null }

const TARGET = 1200;
const OVERLAP = 150;

/** Splits on paragraphs, keeps the nearest Markdown heading, and hard-splits only oversized paragraphs. */
export function chunkText(text: string, page: number | null = null): Chunk[] {
  const out: Chunk[] = [];
  let heading: string | null = null;
  let buf = "";
  const flush = () => {
    if (buf.trim()) out.push({ content: buf.trim(), heading, page });
    buf = "";
  };
  for (const raw of text.replace(/\r/g, "").replaceAll("\u0000", "").split(/\n{2,}/)) {
    const para = raw.trim();
    if (!para) continue;
    const h = /^#{1,4}\s+(.+)$/m.exec(para);
    if (h && para.startsWith("#")) {
      flush();
      heading = h[1]!.trim();
      const rest = para.slice(para.indexOf("\n") + 1);
      if (!para.includes("\n")) continue;
      buf = rest;
      continue;
    }
    if (buf && buf.length + para.length > TARGET) {
      const tail = buf.slice(-OVERLAP);
      flush();
      buf = tail.slice(tail.indexOf(" ") + 1) + "\n\n";
    }
    if (para.length > TARGET * 1.5) {
      for (let i = 0; i < para.length; i += TARGET - OVERLAP) {
        buf += para.slice(i, i + TARGET);
        flush();
      }
    } else buf += (buf && !buf.endsWith("\n\n") ? "\n\n" : "") + para;
  }
  flush();
  return out;
}
