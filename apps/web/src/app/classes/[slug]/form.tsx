"use client"
import { gbp } from "@sc/shared"
import { Field } from "@sc/ui"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent } from "react"
import { useCard } from "@/components/card-form"
import { Turnstile } from "@/components/turnstile"
import { useReady } from "@/components/use-ready"
import type { PayConfig } from "@/lib/server"
import { registerAction } from "./actions"

export function RegisterForm({ classId, slug, price, config, siteKey }: { classId: string; slug: string; price: number; config: PayConfig; siteKey: string }) {
  const router = useRouter()
  const ready = useReady()
  const { fields, pay } = useCard(config)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; n: number } | null>(null)
  const [done, setDone] = useState<{ message?: string; link?: string } | null>(null)
  const started = useRef<{ who: string; at: number; paymentId: string; clientSecret: string } | null>(null)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const who = `${form.get("name")}|${form.get("email")}`
    const fail = (text: string) => { setError({ text, n: Date.now() }); setBusy(false) }
    setBusy(true); setError(null)
    try {
      // The seat is held for 15 minutes, so a declined card can be tried again on the same payment.
      if (!started.current || started.current.who !== who || Date.now() - started.current.at > 14 * 60_000) {
        const r = await registerAction(form)
        if ("error" in r) return fail(r.error)
        if (!("clientSecret" in r)) return setDone(r)
        started.current = { who, at: Date.now(), ...r }
      }
      const problem = await pay(started.current.clientSecret, String(form.get("card-name") || form.get("name")), String(form.get("email")))
      if (problem) return fail(problem)
      router.push(`/classes/${slug}/done?payment=${started.current.paymentId}`)
    } catch { fail("We lost the connection. Please check your email before trying again.") }
  }
  if (done) return <div className="stack-form" role="status"><p className="note good">{done.message ?? "You’re registered. Keep your personal link safe. We’ve emailed it to you too."}</p>{done.link ? <Link href={done.link} className="btn wide">{"Open your class page   →"}</Link> : null}</div>
  return (
    <form method="post" onSubmit={submit} className="stack-form">
      <input type="hidden" name="class" value={classId} />
      <Field id="name" label="Full name" placeholder="Your full name" autoComplete="name" required maxLength={100} />
      <Field id="email" label="Email address" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} />
      {price ? fields : null}
      <Turnstile siteKey={siteKey} turn={error?.n} />
      {error ? <p className="note bad" role="alert">{error.text}</p> : null}
      <button className="btn wide" disabled={!ready || busy}>{busy ? "Please wait…" : price ? `Pay ${gbp(price)} and register   →` : "Register   →"}</button>
    </form>
  )
}
