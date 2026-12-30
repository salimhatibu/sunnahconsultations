/* eslint-disable @next/next/no-img-element */
import { listClassesAdmin } from "@sc/db"
import { clock, shortDate, zoneName } from "@sc/shared"
import { mediaUrl } from "@sc/ui"
import Link from "next/link"
import { Head, Pill, Tabs } from "@/components/ui"
import { db } from "@/lib/server"

export const metadata = { title: "Live classes" }
export default async function Classes({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams, open = tab === "past" || tab === "drafts" ? tab : "upcoming"
  const d = await db(), rows = await listClassesAdmin(d, open), upcoming = open === "upcoming" ? rows.length : (await listClassesAdmin(d, "upcoming")).length
  return (
    <>
      <Head title="Live classes" sub="Schedule classes, manage registrations and go live."><Link href="/classes/new" className="btn">+  Schedule class</Link></Head>
      <div className="work"><Tabs base="/classes" open={open} tabs={[["upcoming", `Upcoming (${upcoming})`], ["past", "Past classes"], ["drafts", "Drafts"]]} />
        {rows.length ? <div className="cards two">{rows.map((c) => <article className="item" key={c.id}><div className="art">{c.poster_key ? <img src={mediaUrl(c.poster_key) ?? ""} alt="" /> : null}</div><div className="between"><Pill state={c.status} /><strong>{c.taken} registered</strong></div><h2>{c.title}</h2><p>{c.starts_at ? `${shortDate(c.starts_at)}  •  ${clock(c.starts_at)} ${zoneName(c.starts_at)}  •  ${c.duration_min} minutes` : "Date to be announced"}</p><div className="between">{["scheduled", "live"].includes(c.status) ? <Link className="btn" href={`/classes/${c.id}/studio`}>Open studio</Link> : <span />}<Link className="link plain" href={`/classes/${c.id}`}>{open === "past" ? "View class" : "Edit class"}</Link></div></article>)}</div> : <p className="empty">Nothing here yet.</p>}
      </div>
    </>
  )
}
