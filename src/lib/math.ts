/** Keeps money and maths apart. Both use "$", and lessons, teachers and AI replies all mix them:
 *  "$\$80$" is maths containing a price, "$5 and $6" is two prices and no maths.
 *  The rule for maths is Pandoc's: no space just inside the signs and no digit straight after the closing one. */
const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/;
const TOKEN = /\\\$|\$\$([\s\S]+?)\$\$|\$(?!\s)((?:\\[\s\S]|[^$\\\n])+?)(?<![\s\\])\$(?!\d)|\$/g;
const inside = (tex: string) => tex.replaceAll("\\$", "\\text{\\textdollar}");

export const normaliseMath = (source: string) =>
  source
    .split(CODE)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(TOKEN, (_all, block?: string, inline?: string) => {
            if (block !== undefined) return `$$${inside(block)}$$`;
            if (inline !== undefined) return `$${inside(inline)}$`;
            return "\\$";
          }),
    )
    .join("");
