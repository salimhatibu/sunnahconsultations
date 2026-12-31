import "server-only"
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { audit, emailFrom, flushEmails, LuluRefusal, RealtimeBusyError, SaveError, siteFrom, StripeError, stripeFrom, type D1 } from "@sc/db"
import type { FormState } from "@sc/ui/form"
import { headers } from "next/headers"
import { unstable_rethrow } from "next/navigation"
import { after } from "next/server"
import { cache } from "react"
import { adminEmail } from "./access"

export const env = async () => (await getCloudflareContext({ async: true })).env
export const site = () => siteFrom(process.env)
export const stripe = () => stripeFrom(process.env)

/** Every page, action and route calls this. The Worker checks too, so neither is the only lock. */
export const requireAdmin = cache(async (): Promise<string> => {
  const email = await adminEmail(await headers(), process.env)
  if (email) return email
  // `next dev` has no Access in front of it. This is compiled out of production builds.
  if (process.env.NODE_ENV === "development") return "developer@localhost"
  throw new Error("Not signed in")
})
/** The database, only for a signed-in admin. */
export const db = async (): Promise<D1> => {
  await requireAdmin()
  return (await env()).DB
}
export const sendSoon = () => after(async () => {
  try { await flushEmails((await env()).DB, emailFrom(process.env), 20) } catch (error) { console.error(JSON.stringify({ message: "email flush failed", error: String(error) })) }
})
/** Runs one admin action: signed in, written to the activity log, and with failures explained instead of thrown. */
export async function act(action: string, target: string, job: (d: D1, who: string) => Promise<string | void>): Promise<FormState> {
  const who = await requireAdmin(), d = await db()
  try {
    const message = await job(d, who)
    await audit(d, who, action, target)
    sendSoon()
    return { ok: true, message: message ?? "Saved." }
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof SaveError || error instanceof LuluRefusal) return { error: error.message }
    console.error(JSON.stringify({ message: "admin action failed", action, target, error: String(error) }))
    if (error instanceof StripeError) return { error: `Stripe said: ${error.message}` }
    if (error instanceof RealtimeBusyError) return { error: "The live video service is busy. Please try again in a moment." }
    return { error: "Something went wrong and this may not have been saved. Please check and try again." }
  }
}
/** Same-site requests only, for routes that are not server actions. */
export const fromHere = (request: Request) => (request.headers.get("sec-fetch-site") ?? "same-origin") === "same-origin"
export const field = (form: FormData, name: string) => String(form.get(name) ?? "")
export const key = (form: FormData, name: string, prefix: string): string | null => {
  const v = field(form, name)
  return v.startsWith("art:") ? (/^art:[\w-]+$/.test(v) ? v : null) : v.startsWith(prefix) && /^[\w./-]+$/.test(v) && !v.includes("..") ? v : null
}
export const emailLive = () => String(process.env.EMAIL_LIVE) === "true"
