/** The parts of an R2 bucket this package needs. */
export type Bucket = {
  head(key: string): Promise<{ size: number; httpEtag: string } | null>
  get(key: string, options?: { range: { offset: number; length: number } }): Promise<{ body: ReadableStream; arrayBuffer(): Promise<ArrayBuffer> } | null>
  put(key: string, body: ReadableStream): Promise<unknown>
  delete(key: string): Promise<void>
}
export const VIDEO_PREFIX = "videos/"
export const VIDEO_LIMIT = 5 * 1024 ** 3
const TYPES = { mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", m4a: "audio/mp4" } as const
export type VideoKind = keyof typeof TYPES
export const newVideoKey = (kind: VideoKind) => `${VIDEO_PREFIX}${crypto.randomUUID()}.${kind}`
export const isVideoKey = (key: string) => /^videos\/[0-9a-f-]{36}\.(mp4|webm|mp3|m4a)$/.test(key)
/** Audio is played in the listening room; anything else in the video player. */
export const isAudioKey = (key: string | null | undefined) => /\.(mp3|m4a)$/.test(key ?? "")

/**
 * What a recording really is, from its first bytes. QuickTime files are left out: many browsers can't play them.
 * `audio` says the file was offered as sound, which an M4A's bytes don't always show.
 */
export function videoKind(b: Uint8Array, audio = false): VideoKind | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  if (text(4, 8) === "ftyp") return text(8, 12) === "qt  " ? null : audio || /^M4[AB] $/.test(text(8, 12)) ? "m4a" : "mp4"
  // MP3: a tag, or a frame that starts straight away.
  if (text(0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) === 0x02)) return "mp3"
  return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? "webm" : null
}

export function parseRange(header: string | null, size: number): { offset: number; length: number } | null | "invalid" {
  if (!header) return null
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m || (!m[1] && !m[2])) return "invalid"
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  return start >= size || end < start ? "invalid" : { offset: start, length: end - start + 1 }
}

const STEP = 8 * 1024 * 1024
/**
 * Part of a video. A player asks for "everything from here"; it gets a slice and asks again, so
 * no single request runs for the length of a class, and access is checked again as it plays.
 */
export async function videoResponse(request: Request, bucket: Bucket, key: string): Promise<Response> {
  const head = await bucket.head(key)
  if (!head) return Response.json({ error: "This video isn’t available right now." }, { status: 404, headers: { "cache-control": "no-store" } })
  const base = {
    "content-type": TYPES[key.slice(key.lastIndexOf(".") + 1) as VideoKind] ?? "video/mp4", "accept-ranges": "bytes", etag: head.httpEtag, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex", "cross-origin-resource-policy": "same-origin", "content-disposition": "inline",
  }
  const same = request.headers.get("if-range")
  let part = parseRange(same && same !== head.httpEtag ? null : request.headers.get("range"), head.size)
  if (part === "invalid") return new Response(null, { status: 416, headers: { ...base, "content-range": `bytes */${head.size}` } })
  if (part) part = { offset: part.offset, length: Math.min(part.length, STEP) }
  const file = await bucket.get(key, part ? { range: part } : undefined)
  if (!file) return Response.json({ error: "This video isn’t available right now." }, { status: 404, headers: { "cache-control": "no-store" } })
  return new Response(file.body, { status: part ? 206 : 200, headers: { ...base, "content-length": String(part ? part.length : head.size), ...(part ? { "content-range": `bytes ${part.offset}-${part.offset + part.length - 1}/${head.size}` } : {}) } })
}
/** Only this site's own player may ask for a video. Pasting the address elsewhere shows nothing. */
export const fromPlayer = (request: Request) => {
  const site = request.headers.get("sec-fetch-site"), dest = request.headers.get("sec-fetch-dest")
  return (!site || site === "same-origin") && (!dest || dest === "video" || dest === "audio" || dest === "empty")
}
