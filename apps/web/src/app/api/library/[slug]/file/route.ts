import { ownedBook } from "@sc/db"
import { db, env, getCustomer, throttled } from "@/lib/server"

const PRIVATE = { "cache-control": "private, no-store, max-age=0", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-robots-tag": "noindex", "cross-origin-resource-policy": "same-origin", "content-security-policy": "default-src 'none'; sandbox" }
const deny = (status: number, error: string) => Response.json({ error }, { status, headers: PRIVATE })

function parseRange(header: string | null, size: number): { offset: number; length: number } | null | "invalid" {
  if (!header) return null
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m || (!m[1] && !m[2])) return "invalid"
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  return start >= size || end < start ? "invalid" : { offset: start, length: end - start + 1 }
}

/** The file behind a bought book. Ownership is worked out from paid orders on every request, so a refund ends access at once. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  // Pasting this address into a tab, a frame or another site shows nothing.
  const site = request.headers.get("sec-fetch-site"), dest = request.headers.get("sec-fetch-dest")
  if ((site && site !== "same-origin") || (dest && dest !== "empty")) return deny(403, "Open this book from your library.")
  const me = await getCustomer()
  if (!me) return deny(401, "Please sign in.")
  const book = await ownedBook(await db(), me.id, (await params).slug)
  if (!book?.pdf_key) return deny(404, "Not in your library.")
  const range = request.headers.get("range")
  if ((!range || range.startsWith("bytes=0-")) && (await throttled("book-file", 300, 3600, { value: me.id, limit: 60 }))) return deny(429, "Too many requests. Please wait a little.")
  const bucket = (await env()).LIBRARY
  const head = await bucket.head(book.pdf_key)
  if (!head) return deny(404, "This book isn’t available right now.")
  const part = parseRange(range, head.size)
  if (part === "invalid") return new Response(null, { status: 416, headers: { ...PRIVATE, "content-range": `bytes */${head.size}` } })
  const file = await bucket.get(book.pdf_key, part ? { range: part } : undefined)
  if (!file) return deny(404, "This book isn’t available right now.")
  return new Response(file.body as unknown as BodyInit, {
    status: part ? 206 : 200,
    headers: { ...PRIVATE, "content-type": "application/pdf", "accept-ranges": "bytes", "content-length": String(part ? part.length : head.size), ...(part ? { "content-range": `bytes ${part.offset}-${part.offset + part.length - 1}/${head.size}` } : {}) },
  })
}
