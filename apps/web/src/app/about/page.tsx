import { Art } from "@sc/ui"
import type { Metadata } from "next"
import Link from "next/link"
import { Page } from "@/components/page"

export const metadata: Metadata = { title: "About", description: "Sunnah Consultations was founded by Abu Ibrahim Fahad al-Keeni, a student of knowledge and marital coach." }
export default function About() {
  return (
    <Page>
      <div className="cols">
        <div className="col">
          <p className="tag">About us</p>
          <h1>Counsel rooted in the Sunnah</h1>
          <p>Sunnah Consultations was founded by Abu Ibrahim Fahad al-Keeni to help Muslim couples build marriages on knowledge, patience and mercy.</p>
          <h2 className="t29">Abu Ibrahim Fahad al-Keeni</h2>
          <p>Abu Ibrahim is a student of knowledge who has studied in Yemen, Egypt and Saudi Arabia. He has experience as a marital coach and has himself been married for close to two decades.</p>
          <p>Through private counselling, live classes, recordings and books, he shares practical guidance drawn from the Quran and the Sunnah for every stage of marriage.</p>
          <div className="row"><Link href="/counselling" className="btn">Book a session</Link><Link href="/classes" className="btn line">Explore classes</Link></div>
        </div>
        <div className="about-art"><Art src="art:garden-arch" sizes="(max-width: 900px) 100vw, 548px" /></div>
      </div>
      <section className="three" aria-label="How we can help">
        {[["Private counselling", "Meet one-to-one or as a couple over a private video call.", "/counselling", "Book a session"], ["Live classes", "Learn with others, and ask your questions as you go.", "/classes", "See classes"], ["Books and recordings", "Read and watch at your own pace, whenever you need to.", "/books", "Visit the bookshop"]].map(([t, x, h, l]) => (
          <div key={t}><h3 className="t24">{t}</h3><p>{x}</p><Link href={h} className="link">{l}</Link></div>
        ))}
      </section>
    </Page>
  )
}
