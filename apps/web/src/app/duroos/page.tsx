/* eslint-disable @next/next/no-img-element */
import { allLessons, listSeries, singleLessons } from "@sc/db"
import { mediaUrl } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { Page } from "@/components/page"
import { aboutLesson } from "@/lib/duroos"
import { db } from "@/lib/server"

export const metadata: Metadata = { title: "Duroos", description: "Free lessons and series, to listen to or watch." }
export default async function Duroos({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams
  const d = await db()
  const [series, singles, every] = await Promise.all([listSeries(d), singleLessons(d), allLessons(d)])
  const topics = [...new Set(every.map((r) => r.category).filter(Boolean))]
  // A series is shown under a topic when any of its lessons has it.
  const shownSeries = topic ? series.filter((s) => every.some((r) => r.series_id === s.id && r.category === topic)) : series
  const shown = topic ? singles.filter((r) => r.category === topic) : singles
  return (
    <Page back={["/", "Back to home"]}>
      <div className="duroos-head"><h1>Duroos</h1><p>Free lessons and series. Create a free account to listen; your place is kept on this device, so you can carry on where you stopped.</p></div>
      {topics.length > 1 ? (
        <nav className="chips" aria-label="Topics">
          <Link href="/duroos" className="chip" aria-current={topic ? undefined : "page"}>All</Link>
          {topics.map((c) => <Link key={c} href={`/duroos?topic=${encodeURIComponent(c)}`} className="chip" aria-current={topic === c ? "page" : undefined}>{c}</Link>)}
        </nav>
      ) : null}
      {shownSeries.length ? (
        <section className="duroos-section"><h2>Series</h2>
          <div className="series-grid">{shownSeries.map((s) => (
            <Link key={s.id} href={`/duroos/series/${s.slug}`} className="series-card">
              <span className="series-cover">{s.cover_key ? <img src={mediaUrl(s.cover_key, true) ?? ""} alt="" loading="lazy" /> : <span aria-hidden="true">✦</span>}</span>
              <strong dir="auto">{s.title}</strong><span className="meta">{s.lessons} {s.lessons === 1 ? "lesson" : "lessons"}</span>
            </Link>
          ))}</div>
        </section>
      ) : null}
      {shown.length ? (
        <section className="duroos-section"><h2>Single lessons</h2>
          <ul className="lesson-list">{shown.map((r) => (
            <li key={r.id}><Link href={`/duroos/${r.slug}?play=1`}><span><strong dir="auto">{r.title}</strong><span className="meta">{aboutLesson(r)}</span></span><span className="lesson-play" aria-hidden="true">▶</span></Link></li>
          ))}</ul>
        </section>
      ) : null}
      {shownSeries.length || shown.length ? null : <p>No lessons here yet. Please check back soon.</p>}
    </Page>
  )
}
