"use client"
import type { StripeCardNumberElement, Stripe } from "@stripe/stripe-js"
import { Field } from "@sc/ui"
import { useEffect, useRef, useState, type ReactNode } from "react"
import type { PayConfig } from "@/lib/server"

const STYLE = { base: { fontFamily: "DM Sans, system-ui, sans-serif", fontSize: "16px", lineHeight: "22.4px", color: "#33131d", "::placeholder": { color: "#705d61" } }, invalid: { color: "#8a1c1c" } }

/**
 * Card fields in the site's own design. Number, expiry and code are Stripe's
 * secure frames, so card details never reach this site.
 */
export function useCard(config: PayConfig): { fields: ReactNode; pay: (clientSecret: string, name: string, email: string) => Promise<string | null> } {
  // Held as state, not refs: counselling shows these boxes only after a time is held, and Stripe must be set up then.
  const [number, setNumber] = useState<HTMLDivElement | null>(null)
  const [expiry, setExpiry] = useState<HTMLDivElement | null>(null)
  const [cvc, setCvc] = useState<HTMLDivElement | null>(null)
  const stripe = useRef<Stripe | null>(null)
  const card = useRef<StripeCardNumberElement | null>(null)
  const [problem, setProblem] = useState("")
  useEffect(() => {
    if (!config.key || config.demo || !number || !expiry || !cvc) return
    let gone = false
    const made: { destroy(): void }[] = []
    import("@stripe/stripe-js/pure").then(({ loadStripe }) => loadStripe(config.key)).then((s) => {
      if (gone || !s) return
      const elements = s.elements()
      const classes = { focus: "StripeElement--focus" }
      const a = elements.create("cardNumber", { style: STYLE, classes, placeholder: "1234 5678 9012 3456" })
      const b = elements.create("cardExpiry", { style: STYLE, classes, placeholder: "MM / YY" })
      const c = elements.create("cardCvc", { style: STYLE, classes, placeholder: "CVC" })
      a.mount(number); b.mount(expiry); c.mount(cvc)
      made.push(a, b, c)
      stripe.current = s; card.current = a
    }).catch(() => setProblem("The card form didn’t load. Please check your connection and reload the page."))
    return () => { gone = true; stripe.current = null; card.current = null; made.forEach((e) => e.destroy()) }
  }, [config.key, config.demo, number, expiry, cvc])

  const fields = config.demo ? <p className="note">Local demo. No card is needed and no money moves.</p> : !config.key ? <p className="note">Card payments aren’t switched on yet.</p> : (
    <>
      <Field id="card-name" label="Name on card" placeholder="Full name" autoComplete="cc-name" required maxLength={100} />
      <div className="field"><span className="label">Card number</span><div className="input" ref={setNumber} /></div>
      <div className="two"><div className="field"><span className="label">Expiry date</span><div className="input" ref={setExpiry} /></div><div className="field"><span className="label">Security code</span><div className="input" ref={setCvc} /></div></div>
      {problem ? <p className="note bad" role="alert">{problem}</p> : null}
    </>
  )
  async function pay(clientSecret: string, name: string, email: string): Promise<string | null> {
    if (config.demo) {
      const res = await fetch(`http://localhost:4242/v1/payment_intents/${clientSecret.split("_secret_")[0]}/demo_pay`, { method: "POST" }).catch(() => null)
      return res?.ok ? null : "Start the stand-in first with: pnpm stripe:stub"
    }
    if (!stripe.current || !card.current) return "The card form is still loading. Please try again in a moment."
    const { error, paymentIntent } = await stripe.current.confirmCardPayment(clientSecret, { payment_method: { card: card.current, billing_details: { name, email } } })
    // Already paid, for example in another tab: carry on to the confirmation.
    if (error) return error.payment_intent?.status === "succeeded" ? null : (error.message ?? "Your card wasn’t accepted. Please try another.")
    return paymentIntent.status === "succeeded" || paymentIntent.status === "processing" ? null : "The payment didn’t finish. Please try again."
  }
  return { fields, pay }
}
