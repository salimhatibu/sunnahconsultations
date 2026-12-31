/* eslint-disable @next/next/no-img-element */
import { listRecordingsAdmin, tabCounts, type Tab } from "@sc/db"
import { mediaUrl } from "@sc/ui"
import Link from "next/link"
import { Head, Pill, Tabs } from "@/components/ui"
import { db, site } from "@/lib/server"

export const metadata = { title: "Recordings" }
const VIDEO: Record<string, string> = { none: "No video yet", uploading: "Saving video", processing: "Saving video", error: "Video problem" }
export default async function Recordings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams, open: Tab = tab === "draft" || tab === "archived" ? tab : "published"
  const d = await db(), [rows, n] = await Promise.all([listRecordingsAdmin(d, open), tabCounts(d, "recording")])
  return (
    <>
      <Head title="Recordings" sub="Publish class recordings and manage your video library."><Link href="/recordings/series" className="btn white">Duroos series</Link><Link href="/recordings/new" className="btn">+  Add recording</Link></Head>
      <div className="work"><Tabs base="/recordings" open={open} tabs={[["published", `Published (${n.published})`], ["draft", `Drafts (${n.draft})`], ["archived", `Archived (${n.archived})`]]} />
        {rows.length ? <div className="cards">{rows.map((r) => <article className="item" key={r.id}><div className="art">{r.thumb_key ?? r.art ? <img src={mediaUrl(r.thumb_key ?? r.art, true) ?? ""} alt="" /> : null}</div><div className="between"><Pill state={open} label={VIDEO[r.video_status]} /><strong>{r.duration_s ? (r.duration_s < 60 ? "Under a minute" : `${Math.round(r.duration_s / 60)} minutes`) : ""}</strong></div><h2>{r.title}</h2><p>{[r.section === "duroos" ? "Duroos" : "Class", r.category, r.visibility === "public" ? "Public" : r.visibility === "unlisted" ? "Unlisted" : "Registered attendees", r.is_sample ? "Sample" : ""].filter(Boolean).join("  •  ")}</p><div className="between"><Link className="btn white" href={`/recordings/${r.id}`}>Edit recording</Link>{open === "published" ? <a className="link" href={`${site().url}/${r.section === "duroos" ? "duroos" : "recordings"}/${r.slug}`} target="_blank" rel="noreferrer">Preview</a> : null}</div></article>)}</div> : <p className="empty">Nothing here yet.</p>}
      </div>
    </>
  )
}
