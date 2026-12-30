// Entry point for the public Worker. Wraps the OpenNext build, which only exists after `pnpm cf:build`.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import { default as handler } from "./.open-next/worker.js"
import { contentPolicy, SECURITY_HEADERS } from "./src/lib/csp"

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    // Everyone ends up on the site's one secure address: http, old workers.dev and www links move to it.
    const home = new URL(env.PUBLIC_URL)
    if ((request.method === "GET" || request.method === "HEAD") && home.protocol === "https:" && (url.protocol === "http:" || (url.hostname !== home.hostname && (url.hostname.endsWith(".workers.dev") || url.hostname === `www.${home.hostname}`)))) {
      return Response.redirect(new URL(url.pathname + url.search, home).toString(), 301)
    }
    // Next.js reads the nonce from the request's policy and puts it on its own scripts.
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
    // The payment stand-in is reachable only while the site itself runs on localhost.
    const policy = contentPolicy(nonce, env.STREAM_CUSTOMER_CODE, /^http:\/\/localhost(:|$)/.test(String(env.PUBLIC_URL)) ? "http://localhost:4242" : "")
    const headers = new Headers(request.headers)
    headers.set("content-security-policy", policy)
    const response: Response = await handler.fetch(new Request(request, { headers }), env, ctx)
    const out = new Response(response.body, response)
    if (!out.headers.has("content-security-policy")) out.headers.set("content-security-policy", policy)
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) if (!out.headers.has(key)) out.headers.set(key, value)
    return out
  },
} satisfies ExportedHandler<CloudflareEnv>
