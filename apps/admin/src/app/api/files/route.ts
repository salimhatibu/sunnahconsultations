import { env, fromHere, requireAdmin } from "@/lib/server"

const LIMIT = { image: 10 * 1024 * 1024, pdf: 100 * 1024 * 1024 }
type Kind = keyof typeof LIMIT
const bad = (error: string, status = 400) => Response.json({ error }, { status })
const isKind = (k: unknown): k is Kind => k === "image" || k === "pdf"
const bucket = async (kind: Kind) => (kind === "image" ? (await env()).MEDIA : (await env()).LIBRARY)
const PREFIX = { image: "uploads/", pdf: "books/" }

/** What a file really is, from its first bytes. The name and type a browser sends prove nothing. */
function sniff(b: Uint8Array): string | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg"
  if (b[0] === 0x89 && text(1, 4) === "PNG") return "image/png"
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp"
  return text(0, 1024).includes("%PDF-") ? "application/pdf" : null
}
async function target(request: Request) {
  await requireAdmin()
  if (!fromHere(request)) return null
  const q = new URL(request.url).searchParams, kind = q.get("kind"), key = q.get("key") ?? "", upload = q.get("upload") ?? ""
  return isKind(kind) && key.startsWith(PREFIX[kind]) && /^[\w/.-]+$/.test(key) && !key.includes("..") && upload ? { kind, key, upload, part: Number(q.get("part")) } : null
}

export async function POST(request: Request) {
  await requireAdmin()
  const b = fromHere(request) ? ((await request.json().catch(() => null)) as { kind?: string; name?: string; size?: number } | null) : null
  if (!b || !isKind(b.kind) || !b.size) return bad("Please choose a file.")
  if (b.size > LIMIT[b.kind]) return bad(`That file is too large. The limit is ${LIMIT[b.kind] / 1048576} MB.`, 413)
  const key = `${PREFIX[b.kind]}${crypto.randomUUID()}${b.kind === "pdf" ? ".pdf" : ""}`
  return Response.json({ key, uploadId: (await (await bucket(b.kind)).createMultipartUpload(key)).uploadId })
}
export async function PUT(request: Request) {
  const t = await target(request)
  if (!t || !Number.isInteger(t.part) || t.part < 1 || t.part > 20) return bad("That upload isn’t valid.")
  const body = await request.arrayBuffer()
  if (!body.byteLength || body.byteLength > 11 * 1024 * 1024) return bad("That part isn’t valid.", 413)
  if (t.part === 1 && (sniff(new Uint8Array(body, 0, Math.min(1024, body.byteLength))) ?? "").split("/")[t.kind === "image" ? 0 : 1] !== t.kind) return bad(t.kind === "pdf" ? "This isn’t a PDF file." : "Please use a JPG, PNG or WebP image.")
  return Response.json({ etag: (await (await bucket(t.kind)).resumeMultipartUpload(t.key, t.upload).uploadPart(t.part, body)).etag })
}
export async function PATCH(request: Request) {
  const t = await target(request)
  const b = (await request.json().catch(() => null)) as { parts?: { partNumber: number; etag: string }[] } | null
  if (!t || !b?.parts?.length) return bad("That upload isn’t valid.")
  const store = await bucket(t.kind)
  const done = await store.resumeMultipartUpload(t.key, t.upload).complete(b.parts)
  const head = await store.get(t.key, { range: { offset: 0, length: 1024 } })
  const type = head ? sniff(new Uint8Array(await head.arrayBuffer())) : null
  if (!type || done.size > LIMIT[t.kind] || (t.kind === "pdf") !== (type === "application/pdf")) { await store.delete(t.key); return bad("That file isn’t the right type or is too large.") }
  if (t.kind === "image") {
    // The public site only serves files stored with an image type, so it is set here, from the bytes themselves.
    const whole = await store.get(t.key)
    if (whole) await store.put(t.key, await whole.arrayBuffer(), { httpMetadata: { contentType: type } })
  }
  return Response.json({ key: t.key })
}
