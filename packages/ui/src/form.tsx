"use client"
import { startTransition, useActionState, type ComponentProps, type FormEvent, type ReactNode } from "react"
import { useFormStatus } from "react-dom"

export type FormState = { ok?: boolean; error?: string; message?: string }
/** React empties a form after its action runs. Sending it this way keeps what was typed, so a mistake can be corrected. */
export const keepValues = (action: (form: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter)
  startTransition(() => action(form))
}
export function ActionForm({ action, confirm, children, ...rest }: { action: (state: FormState, form: FormData) => Promise<FormState>; confirm?: string; children: ReactNode } & Omit<ComponentProps<"form">, "action">) {
  const [state, run, busy] = useActionState(action, {})
  return (
    <form {...rest} action={run} aria-busy={busy} onSubmit={(e) => {
      const ask = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-confirm") ?? confirm
      if (busy || (ask && !window.confirm(ask))) return e.preventDefault()
      keepValues(run)(e)
    }}>
      <fieldset disabled={busy} style={{ display: "contents" }}>{children}</fieldset>
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : state.message ? <p className="note good" role="status">{state.message}</p> : null}
    </form>
  )
}
export function Busy({ children }: { children: ReactNode }) {
  return useFormStatus().pending ? "Please wait…" : children
}
