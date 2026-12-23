import { createCanvas } from "@napi-rs/canvas";
import JSZip from "jszip";

/** What a phone scanning app makes: a PDF page that is only a picture. */
export function scannedPdf(text: string) {
  const c = createCanvas(900, 300);
  const g = c.getContext("2d");
  g.fillStyle = "white";
  g.fillRect(0, 0, 900, 300);
  g.fillStyle = "black";
  g.font = "48px sans-serif";
  g.fillText(text, 30, 150);
  const jpg = c.toBuffer("image/jpeg");
  const draw = "q 600 0 0 200 6 400 cm /I Do Q";
  const objects = [
    Buffer.from("<</Type/Catalog/Pages 2 0 R>>"),
    Buffer.from("<</Type/Pages/Kids[3 0 R]/Count 1>>"),
    Buffer.from("<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</XObject<</I 5 0 R>>>>>>"),
    Buffer.from(`<</Length ${draw.length}>>stream\n${draw}\nendstream`),
    Buffer.concat([Buffer.from(`<</Type/XObject/Subtype/Image/Width 900/Height 300/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`), jpg, Buffer.from("\nendstream")]),
  ];
  let out = Buffer.from("%PDF-1.4\n");
  const at: number[] = [];
  objects.forEach((o, i) => {
    at.push(out.length);
    out = Buffer.concat([out, Buffer.from(`${i + 1} 0 obj`), o, Buffer.from("endobj\n")]);
  });
  const table = at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("");
  return new Uint8Array(Buffer.concat([out, Buffer.from(`xref\n0 6\n0000000000 65535 f \n${table}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${out.length}\n%%EOF`)]));
}

/** The smallest valid Word file. */
export async function docx(text: string) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`);
  return zip.generateAsync({ type: "uint8array" });
}
