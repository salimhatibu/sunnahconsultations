import { unsubscribe } from "@sc/db"
import { db } from "@/lib/server"

const tokenOf = (request: Request) => new URL(request.url).searchParams.get("token") ?? ""

/** One-click unsubscribe (RFC 8058). Mail apps POST here from their own servers, so the token in the address is the proof. */
export async function POST(request: Request) {
  return (await unsubscribe(await db(), tokenOf(request))) ? Response.json({ ok: true }) : Response.json({ error: "This link isn’t valid." }, { status: 404 })
}

/** A mail app that only opens the address gets the page, which asks before doing anything. */
export function GET(request: Request) {
  return new Response(null, { status: 303, headers: { location: `/updates/unsubscribe?token=${encodeURIComponent(tokenOf(request))}` } })
}
