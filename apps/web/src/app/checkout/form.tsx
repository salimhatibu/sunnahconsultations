"use client"
import { gbp } from "@sc/shared"
import { Field } from "@sc/ui"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { useCard } from "@/components/card-form"
import { Turnstile } from "@/components/turnstile"
import { useReady } from "@/components/use-ready"
import type { PayConfig } from "@/lib/server"
import { beginCheckout, deliveryQuote } from "./actions"

type Props = { config: PayConfig; siteKey: string; customer: { name: string; email: string } | null; subtotal: number; needsAddress: boolean; hasDigital: boolean; items: ReactNode; countries: { code: string; name: string }[] }

export function CheckoutForm({ config, siteKey, customer, subtotal, needsAddress, hasDigital, items, countries }: Props) {
  const router = useRouter()
  const ready = useReady()
  const { fields, pay } = useCard(config)
  const [country, setCountry] = useState("GB")
  const [shipping, setShipping] = useState<number | null>(needsAddress ? null : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; signIn?: boolean; n: number } | null>(null)
  // A payment already started for exactly this form is reused after a declined card, so one order never has two charges.
  const started = useRef<{ print: string; clientSecret: string; paymentId: string; email: string } | null>(null)
  useEffect(() => {
    if (!needsAddress) return
    let gone = false
    deliveryQuote(country).then((q) => { if (!gone) setShipping(q.shipping) }).catch(() => {})
    return () => { gone = true }
  }, [country, needsAddress, subtotal])
  const total = shipping === null ? null : subtotal + shipping

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || total === null) return
    const form = new FormData(e.currentTarget)
    const print = JSON.stringify([total, ...["ship-name", "line1", "line2", "city", "region", "postcode", "country", "phone"].map((k) => form.get(k))])
    const fail = (text: string, signIn?: boolean) => { setError({ text, signIn, n: Date.now() }); setBusy(false) }
    setBusy(true); setError(null)
    try {
      if (started.current?.print !== print) {
        const r = await beginCheckout(form)
        if ("error" in r) return fail(r.error, r.signIn)
        started.current = { print, ...r }
      }
      const s = started.current
      if (!s) return
      const problem = await pay(s.clientSecret, String(form.get("card-name") || customer?.name || form.get("name") || ""), s.email)
      if (problem) return fail(problem)
      router.push(`/checkout/done?payment=${s.paymentId}`)
    } catch { fail("We lost the connection. Please check your email before paying again.") }
  }
  return (
    <form method="post" className="cols cols-side" onSubmit={submit}>
      <div className="col stretch">
        <h1>Checkout</h1>
        <h2 className="t27">Contact</h2>
        {customer ? <p>Signed in as <strong>{customer.email}</strong></p> : (
          <>
            <Field id="email" label="Email address" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} />
            <Field id="name" label="Full name" placeholder="Your full name" autoComplete="name" required maxLength={100} />
            <Field id="password" label="Create a password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} hint={`At least 10 characters. You’ll use it to ${hasDigital ? "open your book" : "see your order"}.`} />
            <p>Already have an account? <Link href="/account/sign-in?next=/checkout" className="link plain">Sign in</Link></p>
          </>
        )}
        {needsAddress ? (
          <fieldset className="stack-form bare"><legend className="t27">Delivery address</legend>
            <Field id="ship-name" label="Name" autoComplete="shipping name" required defaultValue={customer?.name} maxLength={100} />
            <Field id="line1" label="Address" autoComplete="shipping address-line1" required maxLength={120} />
            <Field id="line2" label="Flat, building or area (optional)" autoComplete="shipping address-line2" maxLength={120} />
            <div className="two"><Field id="city" label="Town or city" autoComplete="shipping address-level2" required maxLength={80} /><Field id="region" label="County or state (optional)" autoComplete="shipping address-level1" maxLength={80} /></div>
            <div className="two"><Field id="postcode" label="Postcode" autoComplete="shipping postal-code" required={country === "GB"} maxLength={20} /><Field id="phone" label="Phone" type="tel" autoComplete="shipping tel" required maxLength={30} /></div>
            <Field id="country" label="Country"><select id="country" name="country" className="input" value={country} onChange={(e) => { setShipping(null); setCountry(e.target.value) }} autoComplete="shipping country">{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Field>
          </fieldset>
        ) : null}
        <h2 className="t27">Card payment</h2>
        {fields}
        <input type="hidden" name="expected" value={total ?? ""} />
        <Turnstile siteKey={siteKey} turn={error?.n} />
        {error ? <p className="note bad" role="alert">{error.text} {error.signIn ? <Link href="/account/sign-in?next=/checkout">Sign in</Link> : null}</p> : null}
        <button className="btn wide" disabled={!ready || busy || total === null}>{busy ? "Please wait…" : total === null ? "Enter your address" : `Pay ${gbp(total)}   →`}</button>
        <p className="hint">By paying you agree to our <Link href="/terms">terms of use</Link>.{hasDigital ? " Your online book opens straight away and can’t be downloaded." : ""}</p>
      </div>
      <section className="panel">
        <h2>Order summary</h2>
        {items}
        <dl className="sum">
          <div><dt>Subtotal</dt><dd>{gbp(subtotal)}</dd></div>
          <div><dt>{needsAddress ? "Delivery" : "Online access"}</dt><dd>{shipping === null ? "…" : shipping === 0 ? "Free" : gbp(shipping)}</dd></div>
          <div className="total"><dt>Total (GBP)</dt><dd>{total === null ? "…" : gbp(total)}</dd></div>
        </dl>
      </section>
    </form>
  )
}
