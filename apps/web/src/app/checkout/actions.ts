"use server"
import { CheckoutError, checkoutBooks, createCustomer, createSession, customerByEmail, passwordProblem, quoteCart, sendAccountLink, type Address } from "@sc/db"
import { cleanEmail, cleanText, isCountry } from "@sc/shared"
import { bagId, db, getCustomer, isHuman, NO_CARDS, NOT_HUMAN, sendSoon, setSession, site, stripe, throttled, TOO_MANY } from "@/lib/server"

export type Begin = { error: string; signIn?: boolean } | { clientSecret: string; paymentId: string; email: string }

function readAddress(form: FormData): Address | string {
  const f = (k: string, n = 120) => cleanText(form.get(k), n)
  const a: Address = { name: f("ship-name", 100), line1: f("line1"), line2: f("line2"), city: f("city", 80), region: f("region", 80), postcode: f("postcode", 20), country: f("country", 2), phone: f("phone", 30) }
  if (!a.name || !a.line1 || !a.city || !isCountry(a.country)) return "Please fill in the name, address, town and country for delivery."
  if (a.country === "GB" && !/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i.test(a.postcode)) return "Please enter a full UK postcode."
  if (a.phone.replace(/\D/g, "").length < 7) return "Please enter a phone number for the delivery."
  return a
}
export async function deliveryQuote(country: string): Promise<{ shipping: number | null; total: number | null }> {
  const q = await quoteCart(await db(), await bagId(), isCountry(country) ? country : "")
  return { shipping: q.shipping, total: q.total }
}

export async function beginCheckout(form: FormData): Promise<Begin> {
  const s = stripe()
  const bag = await bagId()
  if (!s) return { error: NO_CARDS }
  if (!bag) return { error: "Your bag is empty." }
  const d = await db()
  let me = await getCustomer()
  const email = me?.email ?? cleanEmail(form.get("email"))
  if (!email) return { error: "Please enter a valid email address." }
  if (await throttled("checkout", 40, 3600, { value: email, limit: 15 })) return { error: TOO_MANY }
  if (!(await isHuman(form))) return { error: NOT_HUMAN }
  const quote = await quoteCart(d, bag)
  const address = quote.needsAddress ? readAddress(form) : null
  if (typeof address === "string") return { error: address }
  if (!me) {
    const name = cleanText(form.get("name"), 100)
    const password = form.get("password")
    if (await customerByEmail(d, email)) return { error: "There is already an account with that email address. Please sign in to continue.", signIn: true }
    if (!name) return { error: "Please enter your name." }
    const bad = passwordProblem(password)
    if (bad) return { error: bad }
    me = await createCustomer(d, { email, name, password: password as string })
    if (!me) return { error: "There is already an account with that email address. Please sign in to continue.", signIn: true }
    await setSession(await createSession(d, me.id))
    await sendAccountLink(d, "verify", email, site().url)
    sendSoon()
  }
  try {
    const started = await checkoutBooks(d, s, { cartId: bag, customer: me, address, expected: Number(form.get("expected")) })
    return { ...started, email: me.email }
  } catch (error) {
    if (error instanceof CheckoutError) return { error: error.message }
    console.error(JSON.stringify({ message: "checkout failed", error: String(error) }))
    return { error: "We couldn’t start the payment. You haven’t been charged. Please try again." }
  }
}
