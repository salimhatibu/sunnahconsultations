import { chaptersOf, isAudioKey, lessonsInSeries, recordingBySlug, seriesById } from "@sc/db"
import { mediaUrl } from "@sc/ui"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ListenGate } from "@/components/listen-gate"
import { ListeningRoom } from "@/components/listening-room"
import { Page } from "@/components/page"
import { Player } from "@/components/player"
import { downloadOf, lessonDate, source } from "@/lib/duroos"
import { db, getCustomer } from "@/lib/server"

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ play?: string }> }
const lesson = async (slug: string) => {
  const r = await recordingBySlug(await db(), slug)
  return r?.section === "duroos" && r.visibility === "public" ? r : null
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await lesson((await params).slug)
  return r ? { title: r.title, description: r.description.slice(0, 160) } : {}
}
export default async function Lesson({ params, searchParams }: Props) {
  const r = await lesson((await params).slug)
  if (!r) notFound()
  const d = await db()
  const series = r.series_id ? await seriesById(d, r.series_id) : null
  const all = series ? await lessonsInSeries(d, series.id) : []
  const at = all.findIndex((x) => x.id === r.id)
  const link = (i: number) => (at >= 0 && all[i] ? { href: `/duroos/${all[i].slug}?play=1`, label: `Episode ${all[i].episode ?? i + 1}` } : undefined)
  const back: [string, string] = series ? [`/duroos/series/${series.slug}`, series.title] : ["/duroos", "Duroos"]
  if (!(await getCustomer())) return <Page back={back}><ListenGate title={r.title} description={r.description} next={`/duroos/${r.slug}`} /></Page>
  const src = source(r)
  if (src && isAudioKey(r.video_key)) {
    return <Page back={back}><ListeningRoom key={r.id} id={r.id} src={src} title={r.title} description={r.description} duration={r.duration_s ?? 0} speaker={r.speaker} series={series?.title} episode={at >= 0 ? r.episode ?? at + 1 : null} date={lessonDate(r)} previous={link(at - 1)} next={link(at + 1)} download={downloadOf(r)} autoStart={(await searchParams).play === "1"} /></Page>
  }
  return <Page back={back}><Player src={src} poster={mediaUrl(r.thumb_key ?? r.art)} title={r.title} description={r.description} duration={r.duration_s ?? 0} chapters={await chaptersOf(d, r.id)} why="This lesson isn’t ready yet. Please check back soon." /></Page>
}
