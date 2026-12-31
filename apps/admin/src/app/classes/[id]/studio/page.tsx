import { getClass, listQuestions } from "@sc/db"
import { whenText } from "@sc/shared"
import { mediaUrl } from "@sc/ui"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Head } from "@/components/ui"
import { db, site } from "@/lib/server"
import { Studio } from "./studio"

export const metadata = { title: "Live studio" }
export default async function StudioPage({ params }: { params: Promise<{ id: string }> }) {
  const d = await db(), c = await getClass(d, (await params).id)
  if (!c) notFound()
  if (!["scheduled", "live"].includes(c.status)) return <><Head title="Live studio" sub={c.title} /><div className="work"><div className="plainbox"><p>{c.status === "ended" ? "This class has ended. If you recorded it, the video will appear in Recordings as a draft." : "Give this class a date and time before starting it."}</p><div className="row"><Link className="btn small" href={c.status === "ended" ? "/recordings?tab=draft" : `/classes/${c.id}`}>{c.status === "ended" ? "Go to recordings" : "Edit class"}</Link></div></div></div></>
  return <Studio id={c.id} title={c.title} when={c.starts_at ? whenText(c.starts_at) : ""} registered={c.taken} startedAt={c.status === "live" ? c.started_at : null} recording={Boolean(c.rtk_recording_id)} invite={`${site().url}/classes/${c.slug}`} poster={mediaUrl(c.poster_key)} questions={await listQuestions(d, c.id)} />
}
