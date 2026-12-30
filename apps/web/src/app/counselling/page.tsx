import { openSlots } from "@sc/db"
import { Art } from "@sc/ui"
import type { Metadata } from "next"
import { Page } from "@/components/page"
import { db, payConfig, settings } from "@/lib/server"
import { BookingForm } from "./form"

export const metadata: Metadata = { title: "Book a counselling session", description: "Private Islamic marital counselling by video call, one-to-one or as a couple." }
export default async function Counselling() {
  const s = await settings()
  const open = Boolean(s.priceIndividual || s.priceCouple)
  const slots = open ? await openSlots(await db(), new Date(), s) : []
  return (
    <Page back={["/", "Back to home"]}>
      <div className="cols">
        <div className="col">
          <p className="tag">Private counselling</p>
          <h1>Book a counselling session</h1>
          <p>Meet one-to-one or as a couple for a private video call. Choose a time that works for you, and we’ll email you a link to join.</p>
          <div className="wide-art tall"><Art src="art:garden-arch" sizes="(max-width: 860px) 100vw, 584px" /></div>
          <h2 className="t29">Your first session</h2>
          <p>You’ll have space to share what brought you here, talk through your concerns and agree on a practical next step.</p>
          <p className="meta soft">Sessions last {s.sessionMinutes} minutes. Calls are private and never recorded.</p>
        </div>
        <section className="panel" aria-label="Book a session">
          {slots.length ? <BookingForm slots={slots.map((x) => x.startsAt)} prices={{ individual: s.priceIndividual, couple: s.priceCouple }} policy={s.cancellationPolicy} config={payConfig()} siteKey={process.env.TURNSTILE_SITE_KEY ?? ""} /> : (
            <><h2>{open ? "No times are free just now" : "Bookings open soon"}</h2><p>Please email <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a> and we’ll help you find a time.</p></>
          )}
        </section>
      </div>
    </Page>
  )
}
