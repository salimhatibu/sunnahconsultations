import { all, upcomingClasses } from "@sc/db"
import { Art } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { classWhen } from "@/components/class-card"
import { Page } from "@/components/page"
import { UpdatesForm } from "@/components/updates-form"
import { db } from "@/lib/server"

export const metadata: Metadata = { title: "Live classes", description: "Upcoming live classes on marriage, divorce and family life." }
export default async function Classes() {
  const d = await db()
  const classes = await upcomingClasses(d)
  const undated = classes.every((c) => !c.starts_at)
  const past = await all<{ slug: string; title: string }>(d, `SELECT r.slug, r.title FROM recording r JOIN live_class c ON c.id = r.class_id WHERE r.status = 'published' AND r.visibility = 'public' ORDER BY r.published_at DESC LIMIT 4`)
  return (
    <Page back={["/", "Back to home"]}>
      <div className="cols cols-side">
        <div className="col">
          <div className="wide-art"><Art src="art:tea-valley" sizes="(max-width: 900px) 100vw, 640px" /></div>
          <h1 className="tag">Upcoming live classes</h1>
          {classes.length ? classes.map((c) => (
            <article key={c.id} className="class-row">
              <h2 className="t34"><Link href={`/classes/${c.slug}`}>{c.title}</Link></h2>
              <p className="class-sum">{c.summary}</p>
              <p>{c.description}</p>
              {c.starts_at ? <div className="row"><strong>{classWhen(c)}</strong><Link href={`/classes/${c.slug}`} className="link">{c.status === "live" ? "Join" : "Register"}</Link></div> : null}
            </article>
          )) : <p>There are no classes planned at the moment. Sign up and we’ll tell you when there are.</p>}
          {past.length ? <><h2 className="t29">Watch past classes</h2><ul className="plain">{past.map((r) => <li key={r.slug}><Link href={`/recordings/${r.slug}`} className="link">{r.title}</Link></li>)}</ul></> : null}
        </div>
        <section className="panel" id="updates">
          <h2 className="t34">Get class updates</h2>
          <p>{undated ? `Dates to be announced. Sign up to hear when registration opens${classes.length === 2 ? " for both live classes" : ""}.` : "Sign up to hear about new classes and dates."}</p>
          <UpdatesForm siteKey={process.env.TURNSTILE_SITE_KEY ?? ""} source="class" />
        </section>
      </div>
    </Page>
  )
}
