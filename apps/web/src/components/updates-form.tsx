"use client"
import { keepValues } from "@sc/ui/form"
import { Field } from "@sc/ui"
import { useActionState } from "react"
import { joinUpdates } from "@/app/updates/actions"
import { Turnstile } from "./turnstile"

export function UpdatesForm({ siteKey, source }: { siteKey: string; source: string }) {
  const [state, action, busy] = useActionState(joinUpdates, {})
  if (state.ok) return <p className="note good" role="status">{state.message}</p>
  return (
    <form action={action} onSubmit={keepValues(action)} className="stack-form">
      <input type="hidden" name="source" value={source} />
      <Field id="name" label="Full name" placeholder="Your full name" autoComplete="name" required maxLength={100} />
      <Field id="email" label="Email address" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} />
      <Turnstile siteKey={siteKey} turn={state} />
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={busy}>{busy ? "Sending…" : "Get email updates   →"}</button>
      <p className="hint">We’ll email you when the dates are confirmed. You can unsubscribe at any time.</p>
    </form>
  )
}
