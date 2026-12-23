import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { normaliseMath } from "@/lib/math";
import { cn } from "@/lib/utils";

/** Rendered on the server for lessons and questions. MathML output needs no maths fonts or stylesheet, saving about 300 KB. Raw HTML is never rendered. */
export function Md({ children, className, inline }: { children: string; className?: string; inline?: boolean }) {
  const body = (
    <Markdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[[rehypeKatex, { output: "mathml", throwOnError: false }]]} components={inline ? { p: ({ children }) => <>{children}</> } : { a: ({ href, children }) => <a href={href} target={href?.startsWith("/") ? undefined : "_blank"} rel="noreferrer">{children}</a> }}>
      {normaliseMath(children)}
    </Markdown>
  );
  return inline ? <span className={className}>{body}</span> : <div className={cn("prose", className)}>{body}</div>;
}
