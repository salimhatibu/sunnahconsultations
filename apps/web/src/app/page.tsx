/* eslint-disable @next/next/no-img-element */
import { listBooks, upcomingClasses } from "@sc/db"
import Link from "next/link"
import { BookCard } from "@/components/book-card"
import { Carousel } from "@/components/carousel"
import { ClassCard, classWhen } from "@/components/class-card"
import { Faqs } from "@/components/faqs"
import { listFaqs, listRecordings, minutes } from "@/lib/content"
import { db } from "@/lib/server"

export default async function Home() {
  const d = await db()
  const [classes, recordings, books, faqs] = await Promise.all([upcomingClasses(d), listRecordings(d, 6), listBooks(d), listFaqs(d)])
  const dated = classes.some((c) => c.starts_at)
  return (
    <>
      <section className="hero">
        <img className="hero-img" src="/art/hero.webp" srcSet="/art/hero-800.webp 800w, /art/hero.webp 1792w" sizes="100vw" alt="" fetchPriority="high" />
        <div className="hero-in">
          <h1 className="rise r1">A marriage rooted <em>in mercy.</em></h1>
          <p className="rise r2">Islamic marital counselling, live classes and practical resources for every stage of your marriage.</p>
          <div className="hero-act rise r3">
            <Link href="/counselling" className="btn">Book a session <img src="/art/arrow.svg" alt="" width={19} height={19} /></Link>
            <Link href="/classes" className="btn line">Explore classes</Link>
          </div>
        </div>
      </section>
      {classes.length ? (
        <section className="strip on-dark" aria-label="Next live classes">
          <div className="strip-in">
            <div className="strip-a"><img src="/art/live.svg" alt="" width={28} height={28} /><span className="eyebrow">Live classes</span><i /><p>{(dated ? classes.slice(0, 1) : classes.slice(0, 2)).map((c) => c.title).join(" & ")}</p></div>
            <div className="strip-b"><img src="/art/calendar.svg" alt="" width={21} height={21} />{classWhen(classes[0])}</div>
            <Link href={dated ? `/classes/${classes[0].slug}` : "/classes#updates"} className="strip-c"><span>{dated ? "Register" : "Get email updates"}</span><img src="/art/arrow-light.svg" alt="" width={21} height={21} /></Link>
          </div>
        </section>
      ) : null}
      {classes.length ? (
        <section className="band"><div className="band-in">
          <div className="band-head"><h2>Upcoming live classes</h2>{dated ? <Link href="/classes" className="link">All classes</Link> : <span className="aside">Dates to be announced</span>}</div>
          <div className="grid2">{classes.slice(0, 4).map((c) => <ClassCard key={c.id} c={c} />)}</div>
        </div></section>
      ) : null}
      {recordings.length ? (
        <section className="band sand"><div className="band-in">
          <div className="band-head"><h2>Class recordings</h2><Link href="/recordings" className="link">All recordings</Link></div>
          <Carousel slides={recordings.map((r) => ({ slug: r.slug, title: r.title, description: r.description, image: r.thumb_key ?? r.art, meta: [r.category, minutes(r.duration_s)].filter(Boolean).join("   •   ") }))} />
        </div></section>
      ) : null}
      {books.length ? (
        <section className="band"><div className="band-in">
          <div className="band-head"><h2>The PDF bookshop</h2><Link href="/books" className="link">View all books</Link></div>
          <div className="grid3">{books.slice(0, 3).map((b) => <BookCard key={b.id} b={b} />)}</div>
        </div></section>
      ) : null}
      {faqs.length ? <section className="band sand"><div className="band-in"><h2>Frequently asked questions</h2><Faqs faqs={faqs} /></div></section> : null}
    </>
  )
}
