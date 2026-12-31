import "server-only"
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { allow, customerForSession, emailFrom, flushEmails, getPayment, getSettings, isLocal, settleIntent, siteFrom, stripeFrom, type Customer, type D1 } from "@sc/db"
import { cookies, headers } from "next/headers"
import { after } from "next/server"
import { cache } from "react"

export const env = async () => (await getCloudflareContext({ async: true })).env
export const db = async (): Promise<D1> => (await env()).DB
export const site = () => siteFrom(process.env)
export const stripe = () => stripeFrom(process.env)
export const settings = cache(async () => getSettings(await db()))

const SESSION = "sc_session"
const BAG = "sc_bag"
const cookie = (days: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: site().url.startsWith("https:"), path: "/", maxAge: days * 86_400 })

export const getCustomer = cache(async (): Promise<Customer | null> => customerForSession(await db(), (await cookies()).get(SESSION)?.value))
export const sessionToken = async () => (await cookies()).get(SESSION)?.value
export const setSession = async (token: string) => void (await cookies()).set(SESSION, token, cookie(30))
export const clearSession = async () => void (await cookies()).delete(SESSION)
export const bagId = async () => (await cookies()).get(BAG)?.value
export const setBag = async (id: string) => void (await cookies()).set(BAG, id, cookie(60))

/** Sends queued email once the reply has gone, so nobody waits for the mail provider. The scheduled job catches anything missed. */
export const sendSoon = () =>
  after(async () => {
    try {
      await flushEmails(await db(), emailFrom(process.env), 10)
    } catch (error) {
      console.error(JSON.stringify({ message: "email flush failed", error: String(error) }))
    }
  })

const visitorIp = async () => (await headers()).get("cf-connecting-ip") ?? "local"

/** Whole networks can share one address, so the limit per address is loose and the limit per account is tight. */
export async function throttled(action: string, perIp: number, seconds: number, key?: { value: string; limit: number }): Promise<boolean> {
  const d = await db()
  const checks = [allow(d, `${action}:ip:${await visitorIp()}`, perIp, seconds)]
  if (key) checks.push(allow(d, `${action}:key:${key.value}`, key.limit, seconds))
  return (await Promise.all(checks)).includes(false)
}
export const TOO_MANY = "Too many attempts. Please wait a few minutes and try again."

/**
 * The checks on a public form that names an email address, in an order that matters: the
 * address's own allowance is spent only after the bot check, so someone who can't pass it
 * can't use up another person's attempts and lock them out.
 */
export async function refused(form: FormData, action: string, perIp: number, seconds: number, key: { value: string; limit: number }): Promise<string | null> {
  if (await throttled(action, perIp, seconds)) return TOO_MANY
  if (!(await isHuman(form))) return NOT_HUMAN
  return (await allow(await db(), `${action}:key:${key.value}`, key.limit, seconds)) ? null : TOO_MANY
}

/** Checks the Turnstile answer that came with a public form. Without a secret, forms stay closed. */
export async function isHuman(form: FormData): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET
  const token = form.get("cf-turnstile-response")
  if (!secret || typeof token !== "string" || !token) return false
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret, response: token, remoteip: await visitorIp() }), signal: AbortSignal.timeout(8000),
    })
    return Boolean(((await res.json()) as { success?: boolean }).success)
  } catch {
    return false
  }
}
export const NOT_HUMAN = "We couldn’t check that you’re not a robot. Please wait a moment and try again."
export type FormState = { ok?: boolean; error?: string; message?: string }

/** What the card form needs. The demo form exists only on localhost with the stand-in for Stripe. */
export type PayConfig = { key: string; demo: boolean }
export const payConfig = (): PayConfig => ({ key: process.env.STRIPE_PUBLISHABLE_KEY ?? "", demo: isLocal(process.env) && process.env.STRIPE_SECRET_KEY === "sk_local_demo" })
export const NO_CARDS = "Card payments aren’t switched on yet. Please try again later."

/** Brings a payment up to date when its buyer comes back from paying. */
export async function settlePayment(paymentId: string) {
  const d = await db()
  const payment = await getPayment(d, paymentId)
  const s = stripe()
  if (!payment?.intent_id || !s) return { state: "unknown" as const, payment }
  try {
    const result = await settleIntent(d, s, payment.intent_id, site())
    if (result.state === "paid" || result.state === "refunding") sendSoon()
    return result
  } catch (error) {
    console.error(JSON.stringify({ message: "settle failed", payment: paymentId, error: String(error) }))
    return { state: "waiting" as const, payment }
  }
}

export const isToken = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value)
/** For small JSON endpoints that change something: same site only, and a body of the right shape. */
export async function readJson<T>(request: Request): Promise<Partial<T> | null> {
  const from = request.headers.get("sec-fetch-site")
  if (from && from !== "same-origin") return null
  return (await request.json().catch(() => null)) as Partial<T> | null
}
