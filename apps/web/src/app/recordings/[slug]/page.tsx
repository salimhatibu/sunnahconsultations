import { chaptersOf, isLocked, mayWatch, recordingBySlug, streamFrom } from "@sc/db"
import { mediaUrl } from "@sc/ui"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Page } from "@/components/page"
import { Player } from "@/components/player"
import { db, getCustomer, isToken } from "@/lib/server"

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ ticket?: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await recordingBySlug(await db(), (await params).slug)
  return r ? { title: r.title, description: r.description.slice(0, 160), referrer: "no-referrer", ...(r.visibility === "public" ? {} : { robots: { index: false } }) } : {}
}
export default async function Recording({ params, searchParams }: Props) {
  const d = await db()
  const r = await recordingBySlug(d, (await params).slug)
  if (!r) notFound()
  const { ticket } = await searchParams
  const me = r.visibility === "attendees" ? await getCustomer() : null
  const allowed = await mayWatch(d, r, { ticket: isToken(ticket) ? ticket : undefined, email: me?.emailVerifiedAt ? me.email : null })
  const code = process.env.STREAM_CUSTOMER_CODE, stream = streamFrom(process.env)
  let id = r.stream_uid
  if (allowed && id && isLocked(r)) {
    // Long enough to watch with pauses. A shared link stops working the same day.
    try { id = stream ? await stream.token(id, 8 * 3600) : null } catch (error) { console.error(JSON.stringify({ message: "video token failed", id: r.id, error: String(error) })); id = null }
  }
  const src = allowed && id && code && r.stream_status === "ready" ? `https://customer-${code}.cloudflarestream.com/${id}/manifest/video.m3u8` : null
  const why = !allowed ? "This recording is for people who registered for the class. Please open it from your class link, or sign in with the email address you registered with." : r.is_sample ? "This is a sample. The real video will play here." : "This video isn’t ready yet. Please check back soon."
  return <Page back={["/recordings", "Recordings"]}><Player src={src} poster={mediaUrl(r.thumb_key ?? r.art)} title={r.title} description={r.description} duration={r.duration_s ?? 0} chapters={await chaptersOf(d, r.id)} why={why} /></Page>
}
