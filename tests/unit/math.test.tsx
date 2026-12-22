import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Md } from "@/components/markdown";
import { DEMO_SUBJECTS } from "../../prisma/demo-content";

const html = (s: string) => renderToStaticMarkup(<Md>{s}</Md>);
const seen = (s: string) => html(s).replace(/<annotation[\s\S]*?<\/annotation>/g, "").replace(/<[^>]+>/g, "");

describe("money and maths", () => {
  it("shows a price written inside maths", () => {
    expect(seen(String.raw`Find $15\%$ of $\$80$ now`)).toBe("Find 15% of $80 now");
    expect(html(String.raw`Find $15\%$ of $\$80$`).match(/<math/g)).toHaveLength(2);
  });
  it("leaves ordinary prices alone", () => {
    expect(seen("It costs $5 and then $6 more")).toBe("It costs $5 and then $6 more");
    expect(html("It costs $5 and then $6 more")).not.toContain("<math");
    expect(seen(String.raw`Only \$5`)).toBe("Only $5");
  });
  it("still renders maths, blocks and code", () => {
    expect(html("If $x$ and $y^2$")).toContain("<msup>");
    expect(html("$$\n\\frac{1}{2}\n$$")).toContain("<mfrac>");
    expect(seen("Type `$x$ costs`")).toBe("Type $x$ costs");
  });
  it("renders every piece of demo content without an error", () => {
    for (const s of DEMO_SUBJECTS)
      for (const t of s.topics)
        for (const text of [t.lesson.content, ...t.questions.flatMap((q) => [q.stem, q.explanation ?? "", q.modelAnswer ?? "", ...(q.options ?? [])])]) {
          expect(html(text), text.slice(0, 80)).not.toMatch(/katex-error|<merror/);
          expect(seen(text), text.slice(0, 80)).not.toMatch(/\\(\$|frac|times|text)/);
        }
  });
});
