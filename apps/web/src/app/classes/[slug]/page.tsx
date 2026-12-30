import { canRegister, classBySlug } from "@sc/db"
import { gbp } from "@sc/shared"
import { Art } from "@sc/ui"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { classWhen } from "@/components/class-card"
import { Page } from "@/components/page"
import { UpdatesForm } from "@/components/updates-form"
import { db, payConfig } from "@/lib/server"
import { RegisterForm } from "./form"

type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await classBySlug(await db(), (await params).slug)
  return c ? { title: c.title, description: c.summary } : {}
}
export default async function ClassPage({ params }: Props) {
  const c = await classBySlug(await db(), (await params).slug)
  if (!c) notFound()
  const siteKey = process.env.TURNSTILE_SITE_KEY ?? ""
  const left = c.seat_limit === null ? null : Math.max(0, c.seat_limit - c.taken)
  const open = canRegister(c)
  return (
    <Page back={["/classes", "All live classes"]}>
      <div className="cols cols-side">
        <div className="col">
          <div className="poster"><Art src={c.poster_key} sizes="(max-width: 860px) 100vw, 640px" /></div>
          <p className="tag">{c.status === "live" ? "Live now" : c.status === "ended" ? "Past class" : c.status === "cancelled" ? "Cancelled" : "Upcoming live class"}</p>
          <h1>{c.title}</h1>
          <p className="class-sum">{c.summary}</p>
          {c.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
          {c.starts_at ? <dl className="sum"><div><dt>When</dt><dd>{classWhen(c)}</dd></div><div><dt>Length</dt><dd>{c.duration_min} minutes</dd></div><div><dt>Price</dt><dd>{c.price ? gbp(c.price) : "Free"}</dd></div></dl> : null}
        </div>
        <section className="panel">
          {open && left !== 0 ? (
            <><h2 className="t34">Register</h2>{left !== null && left <= 10 ? <p>{left === 1 ? "One place left." : `${left} places left.`}</p> : <p>We’ll email you a personal link to join.</p>}<RegisterForm classId={c.id} slug={c.slug} price={c.price} config={payConfig()} siteKey={siteKey} /></>
          ) : (
            <><h2 className="t34">Get class updates</h2><p>{open ? "This class is full. Sign up to hear about the next one." : c.status === "announced" ? "Dates to be announced. Sign up to hear when registration opens." : "Registration is closed. Sign up to hear about the next class."}</p><UpdatesForm siteKey={siteKey} source="class" /></>
          )}
        </section>
      </div>
    </Page>
  )
}
