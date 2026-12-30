import type { EmailConfig } from "./email.ts"
import type { Site } from "./payments.ts"
import { luluClient, type Lulu } from "./lulu.ts"
import { realtimeClient, type Realtime } from "./realtime.ts"
import { streamClient, type Stream } from "./stream.ts"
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
export const isIndexable = (env: Vars) => env.ALLOW_INDEXING === "true" && /^https:/.test(siteFrom(env).url) && !/\.workers\.dev$/.test(new URL(siteFrom(env).url).hostname)

const local = (env: Vars, value: string | undefined) => (isLocal(env) ? value : undefined)
export const realtimeFrom = (env: Vars): Realtime | null =>
  env.CF_ACCOUNT_ID && env.RTK_APP_ID && env.RTK_API_TOKEN
    ? realtimeClient({
        accountId: env.CF_ACCOUNT_ID, appId: env.RTK_APP_ID, token: env.RTK_API_TOKEN, base: local(env, env.CF_API_URL),
        presets: { "class-host": env.RTK_HOST_PRESET || "webinar_presenter", "class-viewer": env.RTK_VIEWER_PRESET || "webinar_viewer", "call-host": env.RTK_CALL_HOST_PRESET || "group_call_host", "call-guest": env.RTK_CALL_GUEST_PRESET || "group_call_participant" },
      })
    : null
export const streamFrom = (env: Vars): Stream | null => (env.CF_ACCOUNT_ID && env.STREAM_API_TOKEN ? streamClient({ accountId: env.CF_ACCOUNT_ID, token: env.STREAM_API_TOKEN, base: local(env, env.CF_API_URL) }) : null)
export const luluFrom = (env: Vars): Lulu | null => (env.LULU_CLIENT_KEY && env.LULU_CLIENT_SECRET ? luluClient({ key: env.LULU_CLIENT_KEY, secret: env.LULU_CLIENT_SECRET, live: env.LULU_ENVIRONMENT === "production", base: local(env, env.LULU_API_URL) }) : null)
/** The sites a private video may play on. */
export const videoOrigins = (env: Vars) => [new URL(siteFrom(env).url).host, new URL(siteFrom(env).adminUrl).host]
