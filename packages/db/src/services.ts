import type { EmailConfig } from "./email.ts"
import type { Site } from "./payments.ts"
import { stripeClient, type Stripe } from "./stripe.ts"

type Vars = Record<string, string | undefined>
const url = (value: string | undefined, fallback: string) => (value || fallback).replace(/\/+$/, "")

export const siteFrom = (env: Vars): Site => ({ url: url(env.PUBLIC_URL, "http://localhost:3000"), adminUrl: url(env.ADMIN_URL, "http://localhost:3001") })
/** STRIPE_API_URL points at a stand-in for local tests. It is ignored unless the site itself is local. */
export const stripeFrom = (env: Vars): Stripe | null => (env.STRIPE_SECRET_KEY ? stripeClient(env.STRIPE_SECRET_KEY, isLocal(env) ? env.STRIPE_API_URL : undefined) : null)
export const emailFrom = (env: Vars): EmailConfig => ({
  apiKey: env.RESEND_API_KEY ?? "", from: env.EMAIL_FROM || "Sunnah Consultations <onboarding@resend.dev>", replyTo: env.EMAIL_REPLY_TO, live: env.EMAIL_LIVE === "true", testTo: env.EMAIL_TEST_TO,
})
export const isLocal = (env: Vars) => /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(siteFrom(env).url)
/** Search engines stay out until the site has its own domain. */
export const isIndexable = (env: Vars) => /^https:/.test(siteFrom(env).url) && !/\.workers\.dev$/.test(new URL(siteFrom(env).url).hostname)
