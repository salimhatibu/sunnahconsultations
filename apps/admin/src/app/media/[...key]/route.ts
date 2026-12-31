import { env, requireAdmin } from "@/lib/server"

const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"])
/** Images from the media bucket. Keys are random and never reused. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  await requireAdmin()
  const object = await (await env()).MEDIA.get((await params).key.join("/"))
  const type = object?.httpMetadata?.contentType ?? ""
  if (!object || !TYPES.has(type)) return new Response("Not found", { status: 404 })
  return new Response(object.body as unknown as BodyInit, { headers: { "content-type": type, "cache-control": "private, max-age=86400", "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff", etag: object.httpEtag } })
}
