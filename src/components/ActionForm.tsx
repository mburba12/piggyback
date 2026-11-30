"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/actions/member";

type Action = (state: FormState, fd: FormData) => Promise<FormState>;

export function ActionForm({ action, children, className, hidden }: { action: Action; children: React.ReactNode; className?: string; hidden?: Record<string, string> }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      {state?.ok && state.ok !== "Done" && <div className="alert ok">{state.ok}</div>}
      {children}
    </form>
  );
}

export function Submit({ children, className = "btn", pendingText, name, value }: { children: React.ReactNode; className?: string; pendingText?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value}>
      {pending ? pendingText ?? "Working…" : children}
    </button>
  );
}
