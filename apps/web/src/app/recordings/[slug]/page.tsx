import { chaptersOf, isAudioKey, mayWatch, recordingBySlug } from "@sc/db"
import { mediaUrl } from "@sc/ui"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { ListenGate } from "@/components/listen-gate"
import { ListeningRoom } from "@/components/listening-room"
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
  if (r.section === "duroos") redirect(`/duroos/${r.slug}`)
  const { ticket } = await searchParams
  const me = await getCustomer()
  const allowed = await mayWatch(d, r, { ticket: isToken(ticket) ? ticket : undefined, email: me?.emailVerifiedAt ? me.email : null })
  // The address changes with the file, so a browser never mixes an old copy with a new one.
  const query = new URLSearchParams({ v: r.video_key?.slice(7, 15) ?? "", ...(r.visibility === "attendees" && isToken(ticket) ? { ticket } : {}) })
  if (!me) return <Page back={["/recordings", "Recordings"]}><ListenGate title={r.title} description={r.description} next={`/recordings/${r.slug}${isToken(ticket) ? `?ticket=${ticket}` : ""}`} /></Page>
  const src = allowed && r.video_key && r.video_status === "ready" ? `/api/recordings/${r.slug}/video?${query}` : null
  const why = !allowed ? "This recording is for people who registered for the class. Please open it from your class link, or sign in with the email address you registered with." : r.is_sample ? "This is a sample. The real video will play here." : "This video isn’t ready yet. Please check back soon."
  if (src && isAudioKey(r.video_key)) return <Page back={["/recordings", "Recordings"]}><ListeningRoom id={r.id} src={src} title={r.title} description={r.description} duration={r.duration_s ?? 0} /></Page>
  return <Page back={["/recordings", "Recordings"]}><Player src={src} poster={mediaUrl(r.thumb_key ?? r.art)} title={r.title} description={r.description} duration={r.duration_s ?? 0} chapters={await chaptersOf(d, r.id)} why={why} /></Page>
}
