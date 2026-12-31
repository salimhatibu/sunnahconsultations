"use client"
import { Field } from "@sc/ui"
import { keepValues } from "@sc/ui/form"
import { useActionState } from "react"
import { Turnstile } from "@/components/turnstile"
import { forgotAction, resetAction, signInAction, signUpAction } from "./actions"

export function SignInForm({ siteKey, next }: { siteKey: string; next: string }) {
  const [state, action, busy] = useActionState(signInAction, {})
  return (
    <form action={action} onSubmit={keepValues(action)} className="stack-form">
      <input type="hidden" name="next" value={next} />
      <Field id="email" label="Email address" type="email" autoComplete="email" placeholder="you@example.com" required />
      <Field id="password" label="Password" type="password" autoComplete="current-password" required />
      <Turnstile siteKey={siteKey} turn={state} />
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={busy}>{busy ? "Signing in…" : "Sign in   →"}</button>
    </form>
  )
}
export function SignUpForm({ siteKey, next }: { siteKey: string; next: string }) {
  const [state, action, busy] = useActionState(signUpAction, {})
  return (
    <form action={action} onSubmit={keepValues(action)} className="stack-form">
      <input type="hidden" name="next" value={next} />
      <Field id="name" label="Full name" autoComplete="name" required maxLength={100} />
      <Field id="email" label="Email address" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} />
      <Field id="password" label="Create a password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} hint="At least 10 characters." />
      <Turnstile siteKey={siteKey} turn={state} />
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={busy}>{busy ? "Creating your account…" : "Create account   →"}</button>
    </form>
  )
}
export function ForgotForm({ siteKey }: { siteKey: string }) {
  const [state, action, busy] = useActionState(forgotAction, {})
  if (state.ok) return <p className="note good" role="status">{state.message}</p>
  return (
    <form action={action} onSubmit={keepValues(action)} className="stack-form">
      <Field id="email" label="Email address" type="email" autoComplete="email" placeholder="you@example.com" required />
      <Turnstile siteKey={siteKey} turn={state} />
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={busy}>{busy ? "Sending…" : "Send me a link   →"}</button>
    </form>
  )
}
export function ResetForm({ token }: { token: string }) {
  const [state, action, busy] = useActionState(resetAction, {})
  return (
    <form action={action} onSubmit={keepValues(action)} className="stack-form">
      <input type="hidden" name="token" value={token} />
      <Field id="password" label="New password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} hint="At least 10 characters." />
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn wide" disabled={busy}>{busy ? "Saving…" : "Save password   →"}</button>
    </form>
  )
}
