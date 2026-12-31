"use client"
import { useActionState } from "react"
import { applyCode } from "./actions"

export function CodeForm({ code, applied, fromLink }: { code: string | null; applied: boolean; fromLink?: string }) {
  const [state, action, busy] = useActionState(applyCode, {})
  return (
    <form action={action} className="stack-form">
      {code ? (
        <p className={applied ? "note good" : "note bad"} role="status">{applied ? `Code ${code} applied.` : `Code ${code} doesn’t apply to this bag.`} <button className="link plain" name="do" value="remove">Remove</button></p>
      ) : (
        <div className="field"><label htmlFor="code">Discount code</label><div className="row"><input id="code" name="code" className="input" maxLength={40} autoCapitalize="characters" /><button className="btn white" disabled={busy}>Apply</button></div></div>
      )}
      {fromLink === "invalid" ? <p className="note bad">That discount link has expired or isn’t valid.</p> : null}
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
    </form>
  )
}
