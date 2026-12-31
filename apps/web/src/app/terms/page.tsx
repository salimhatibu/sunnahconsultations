import type { Metadata } from "next"
import { Page } from "@/components/page"
import { settings } from "@/lib/server"

export const metadata: Metadata = { title: "Terms of use" }
export default async function Terms() {
  const s = await settings()
  return (
    <Page narrow><div className="prose">
      <h1>Terms of use</h1>
      <p className="note">Draft for approval. Abu Ibrahim should review this, with legal advice if needed, before the site opens to the public.</p>
      <h2>Counselling</h2><p>You pay when you request a session. If we can’t confirm the time, we refund you in full. Counselling offers religious and practical guidance. It is not medical, legal or emergency help. If you or someone else is in danger, contact your local emergency services.</p>
      {s.cancellationPolicy ? <p>{s.cancellationPolicy}</p> : <p>To change or cancel a session, email <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a> as early as you can.</p>}
      <h2>Live classes</h2><p>Your class link is personal, so please don’t share it. If we cancel a class you paid for, we refund you in full. Classes may be recorded.</p>
      <h2>Books read online</h2><p>You buy the right to read the book yourself on this website while it operates. It can’t be downloaded, copied, shared or resold. Pages carry your email address. If a book is refunded, access to it ends.</p>
      <h2>Printed books</h2><p>We post printed books to the address you give us. If yours arrives damaged or doesn’t arrive, email us and we’ll put it right.</p>
      <h2>Your legal rights</h2><p>Nothing here takes away rights you have under consumer law, including any right to cancel.</p>
      <h2>Contact</h2><p><a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></p>
    </div></Page>
  )
}
