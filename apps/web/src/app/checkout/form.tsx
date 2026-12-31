"use client"
import { gbp } from "@sc/shared"
import { Field } from "@sc/ui"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { useCard } from "@/components/card-form"
import { Turnstile } from "@/components/turnstile"
import { useReady } from "@/components/use-ready"
import type { PayConfig } from "@/lib/server"
import { beginCheckout, deliveryQuote } from "./actions"

type Props = { config: PayConfig; siteKey: string; customer: { name: string; email: string } | null; subtotal: number; initialDiscount: number; code: string | null; needsAddress: boolean; hasDigital: boolean; items: ReactNode; countries: { code: string; name: string }[] }

export function CheckoutForm({ config, siteKey, customer, subtotal, initialDiscount, code, needsAddress, hasDigital, items, countries }: Props) {
  const router = useRouter()
  const ready = useReady()
  const { fields, pay } = useCard(config)
  const [country, setCountry] = useState("GB")
  const [shipping, setShipping] = useState<number | null>(needsAddress ? null : 0)
  const [discount, setDiscount] = useState(initialDiscount)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; signIn?: boolean; n: number } | null>(null)
  useEffect(() => {
    if (!needsAddress) return
    let gone = false
    deliveryQuote(country).then((q) => { if (!gone) { setShipping(q.shipping); setDiscount(q.discount) } }).catch(() => {})
    return () => { gone = true }
  }, [country, needsAddress, subtotal])
  const total = shipping === null ? null : subtotal - discount + shipping

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || total === null) return
    const form = new FormData(e.currentTarget)
    const fail = (text: string, signIn?: boolean) => { setError({ text, signIn, n: Date.now() }); setBusy(false) }
    setBusy(true); setError(null)
    try {
      // Asked every time: the server reuses the payment only while the bag and address still match it.
      const s = await beginCheckout(form)
      if ("error" in s) return fail(s.error, s.signIn)
      if (s.free) return router.push("/account")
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
        {total === 0 ? null : <><h2 className="t27">Card payment</h2>
        {fields}</>}
        <input type="hidden" name="expected" value={total ?? ""} />
        <Turnstile siteKey={siteKey} turn={error?.n} />
        {error ? <p className="note bad" role="alert">{error.text} {error.signIn ? <Link href="/account/sign-in?next=/checkout">Sign in</Link> : null}</p> : null}
        <button className="btn wide" disabled={!ready || busy || total === null}>{busy ? "Please wait…" : total === null ? "Enter your address" : total === 0 ? "Get your book   →" : `Pay ${gbp(total)}   →`}</button>
        <p className="hint">By paying you agree to our <Link href="/terms">terms of use</Link>.{hasDigital ? " Your online book opens straight away and can’t be downloaded." : ""}</p>
      </div>
      <section className="panel">
        <h2>Order summary</h2>
        {items}
        <dl className="sum">
          <div><dt>Subtotal</dt><dd>{gbp(subtotal)}</dd></div>
          {discount ? <div><dt>Discount ({code})</dt><dd>−{gbp(discount)}</dd></div> : null}
          <div><dt>{needsAddress ? "Delivery" : "Online access"}</dt><dd>{shipping === null ? "…" : shipping === 0 ? "Free" : gbp(shipping)}</dd></div>
          <div className="total"><dt>Total (GBP)</dt><dd>{total === null ? "…" : gbp(total)}</dd></div>
        </dl>
      </section>
    </form>
  )
}
