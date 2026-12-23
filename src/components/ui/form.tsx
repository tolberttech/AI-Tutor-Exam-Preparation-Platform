import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const control = "w-full rounded-lg border border-input bg-card px-3 text-base placeholder:text-muted-foreground disabled:opacity-60";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn(control, "h-11", p.type === "file" && "py-2 file:mr-3 file:rounded file:border-0 file:bg-accent file:px-2 file:py-1 file:text-sm", className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea className={cn(control, "min-h-28 py-2.5 leading-relaxed", className)} {...p} />;
/** The native select: works everywhere, uses the phone's own picker, adds no JavaScript. */
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={cn(control, "h-11 pr-8", className)} {...p} />;

export function Field({ label, hint, className, children }: { label: string; hint?: ReactNode; className?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      {children(id)}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
export function Check({ label, hint, className, ...p }: ComponentProps<"input"> & { label: ReactNode; hint?: ReactNode }) {
  return (
    <label className={cn("flex min-h-11 items-start gap-3 py-2", className)}>
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-(--primary)" {...p} />
      <span><span className="block">{label}</span>{hint && <span className="block text-sm text-muted-foreground">{hint}</span>}</span>
    </label>
  );
}
