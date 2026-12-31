import { lessonsInSeries, seriesBySlug } from "@sc/db"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Page } from "@/components/page"
import { SeriesEpisodes } from "@/components/series-episodes"
import { aboutLesson, downloadOf, lessonDate } from "@/lib/duroos"
import { db } from "@/lib/server"

type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await seriesBySlug(await db(), (await params).slug)
  return s ? { title: s.title, description: s.description.slice(0, 160) } : {}
}
export default async function SeriesPage({ params }: Props) {
  const d = await db()
  const s = await seriesBySlug(d, (await params).slug)
  if (!s) notFound()
  const lessons = await lessonsInSeries(d, s.id)
  const speakers = [...new Set(lessons.map((r) => r.speaker).filter(Boolean))].join("  •  ")
  return (
    <Page back={["/duroos", "Duroos"]} narrow>
      <div className="duroos-head"><h1 dir="auto">{s.title}</h1>{speakers ? <p>{speakers}</p> : null}{s.description ? <p>{s.description}</p> : null}</div>
      {lessons.length ? <SeriesEpisodes episodes={lessons.map((r, i) => ({ id: r.id, href: `/duroos/${r.slug}?play=1`, number: r.episode ?? i + 1, title: r.title, about: [aboutLesson(r), lessonDate(r)].filter(Boolean).join("  •  "), duration: r.duration_s ?? 0, download: downloadOf(r) }))} /> : <p>There are no lessons in this series yet.</p>}
    </Page>
  )
}
