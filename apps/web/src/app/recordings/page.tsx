/* eslint-disable @next/next/no-img-element */
import { Art } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { Page } from "@/components/page"
import { listRecordings, minutes } from "@/lib/content"
import { db } from "@/lib/server"

export const metadata: Metadata = { title: "Recordings", description: "Watch past classes on marriage and family life." }
export default async function Recordings({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams
  const every = await listRecordings(await db())
  const categories = [...new Set(every.map((r) => r.category).filter(Boolean))]
  const shown = category ? every.filter((r) => r.category === category) : every
  return (
    <Page back={["/", "Back to home"]}>
      <h1>Class recordings</h1>
      {categories.length > 1 ? (
        <nav className="chips" aria-label="Topics">
          <Link href="/recordings" className="chip" aria-current={category ? undefined : "page"}>All</Link>
          {categories.map((c) => <Link key={c} href={`/recordings?category=${encodeURIComponent(c)}`} className="chip" aria-current={category === c ? "page" : undefined}>{c}</Link>)}
        </nav>
      ) : null}
      {shown.length ? <div className="grid3">{shown.map((r) => (
        <article key={r.id} className="card">
          <Link href={`/recordings/${r.slug}`} className="thumb" tabIndex={-1} aria-hidden="true"><Art src={r.thumb_key ?? r.art} sizes="(max-width: 800px) 100vw, 400px" /><span className="play small"><img src="/art/play-small.svg" alt="" width={27} height={29} /></span></Link>
          <p className="reel-meta">{[r.category, minutes(r.duration_s)].filter(Boolean).join("  •  ")}</p>
          <h2 className="t24"><Link href={`/recordings/${r.slug}`}>{r.title}</Link></h2>
          {r.visibility === "attendees" ? <p className="meta soft">For registered attendees</p> : null}
        </article>
      ))}</div> : <p>No recordings here yet. Please check back soon.</p>}
    </Page>
  )
}
