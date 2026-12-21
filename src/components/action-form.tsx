"use client";
import Link from "next/link";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import type { ActionState } from "@/server/action";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "./ui/button";

type ServerAction = (prev: ActionState | null, form: FormData) => Promise<ActionState>;
const Pending = createContext(false);

/** Submits a server action, keeps what the user typed when it fails, and announces the result. */
export function ActionForm({ action, children, className, reset, confirm }: { action: ServerAction; children: ReactNode; className?: string; reset?: boolean; confirm?: string }) {
  const [state, dispatch, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && reset) ref.current?.reset(); }, [state, reset]);
  return (
    <form
      ref={ref} className={className} aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending || (confirm && !window.confirm(confirm))) return;
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => dispatch(data));
      }}
    >
      <Pending value={pending}>{children}</Pending>
      <div aria-live="polite" className="contents">
        {state?.message && !pending && (
          <p className={cn("mt-3 rounded-lg px-3 py-2 text-sm", state.ok ? "bg-tick-soft text-tick" : "bg-redpen-soft text-redpen")}>
            {state.message}{state.upgrade && <> <Link href="/billing" className="font-semibold underline">See plans</Link></>}
          </p>
        )}
      </div>
    </form>
  );
}
export function Submit({ children, busy = "Saving…", ...props }: ButtonProps & { busy?: string }) {
  const pending = useContext(Pending);
  return <Button type="submit" {...props} disabled={pending || props.disabled}>{pending ? busy : children}</Button>;
}
/** One-button form for simple commands. */
export function ActionButton({ action, values = {}, children, confirm, busy, className, ...props }: Omit<ButtonProps, "action" | "value"> & { action: ServerAction; values?: Record<string, string | undefined>; confirm?: string; busy?: string }) {
  return (
    <ActionForm action={action} confirm={confirm} className={className}>
      {Object.entries(values).map(([k, v]) => v !== undefined && <input key={k} type="hidden" name={k} value={v} />)}
      <Submit busy={busy ?? "Working…"} {...props}>{children}</Submit>
    </ActionForm>
  );
}
