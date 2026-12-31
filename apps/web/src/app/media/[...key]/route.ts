import { env } from "@/lib/server"

const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"])
/** Public images from the media bucket. Keys are random and never reused, so they can be cached for good. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const object = await (await env()).MEDIA.get((await params).key.join("/"))
  const type = object?.httpMetadata?.contentType ?? ""
  if (!object || !TYPES.has(type)) return new Response("Not found", { status: 404 })
  return new Response(object.body as unknown as BodyInit, { headers: { "content-type": type, "cache-control": "public, max-age=31536000, immutable", "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff", etag: object.httpEtag } })
}
