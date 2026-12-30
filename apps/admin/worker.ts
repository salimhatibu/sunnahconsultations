// Entry point for the admin Worker: checks Cloudflare Access before anything else, and runs the scheduled jobs.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import { default as handler } from "./.open-next/worker.js"
import { emailFrom, importRecordings, luluFrom, realtimeFrom, refreshVideos, runJobs, siteFrom, streamFrom, stripeFrom, syncPrintJobs, videoOrigins, type D1 } from "@sc/db"
import { adminEmail } from "./src/lib/access"
import { adminPolicy, HEADERS } from "./src/lib/csp"

type Vars = Record<string, string | undefined>

export default {
  async fetch(request, env, ctx) {
    const vars = env as unknown as Vars
    if (!(await adminEmail(request.headers, vars))) {
      const ready = vars.ACCESS_TEAM_DOMAIN && vars.ACCESS_AUD
      return new Response(ready ? "Please sign in through Cloudflare Access." : "The admin is locked until Cloudflare Access is set up.", { status: ready ? 401 : 503, headers: { ...HEADERS, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } })
    }
    // A sign-in cookie alone must not let another website act as the admin.
    const from = request.headers.get("origin")
    if (request.method !== "GET" && request.method !== "HEAD" && from !== new URL(request.url).origin && from !== siteFrom(vars).adminUrl) return new Response("Not allowed.", { status: 403, headers: { ...HEADERS, "cache-control": "no-store" } })
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
    const policy = adminPolicy(nonce)
    const headers = new Headers(request.headers)
    headers.set("content-security-policy", policy)
    const response: Response = await handler.fetch(new Request(request, { headers }), env, ctx)
    const out = new Response(response.body, response)
    if (!out.headers.has("content-security-policy")) out.headers.set("content-security-policy", policy)
    for (const [key, value] of Object.entries(HEADERS)) if (!out.headers.has(key)) out.headers.set(key, value)
    return out
  },
  async scheduled(_event, env) {
    const vars = env as unknown as Vars, db: D1 = env.DB, site = siteFrom(vars)
    const stream = streamFrom(vars), rt = realtimeFrom(vars), lulu = luluFrom(vars)
    const extra = {
      ...(stream && rt ? { imports: () => importRecordings(db, rt, stream, videoOrigins(vars)) } : {}),
      ...(stream ? { videos: () => refreshVideos(db, stream) } : {}),
      ...(lulu ? { prints: () => syncPrintJobs(db, lulu, site) } : {}),
    }
    console.log(JSON.stringify({ message: "jobs", ...(await runJobs(db, { stripe: stripeFrom(vars), email: emailFrom(vars), site, extra })) }))
  },
} satisfies ExportedHandler<CloudflareEnv>
