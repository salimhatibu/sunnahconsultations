import { getBooking } from "@sc/db"
import { whenText } from "@sc/shared"
import type { Metadata } from "next"
import { KeepChecking } from "@/components/keep-checking"
import { Message } from "@/components/page"
import { db, settlePayment } from "@/lib/server"

export const metadata: Metadata = { title: "Your request", robots: { index: false } }
export default async function Done({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { state, payment } = await settlePayment((await searchParams).payment ?? "")
  if (!payment || payment.purpose !== "session") return <Message title="We can’t find that request." link={["/counselling", "Book a session"]} />
  const b = await getBooking(await db(), payment.ref_id)
  if (state === "mismatch") return <Message title="We need to check this payment." text="We’ve been told about it and will email you. Please don’t pay again." />
  if (b?.status === "pending") return <Message title="Your request has been received." text="Thank you. Once your time is confirmed, we’ll email you a private link to join. If we can’t confirm it, you’ll be refunded in full." link={["/", "Go to the home page"]}><p><strong>{whenText(b.starts_at, b.timezone)}</strong></p></Message>
  if (b?.status === "confirmed" || b?.status === "completed") return <Message title="Your session is confirmed." text="Your private link is in the email we sent you." />
  if (payment.refund_due) return <Message title="That time is no longer available." text="Your payment arrived after the time had been taken, so we’re refunding you in full. Please choose another time." link={["/counselling", "Choose another time"]} />
  if (payment.status === "cancelled") return <Message title="That request was cancelled." text="You haven’t been charged." link={["/counselling", "Choose a time"]} />
  return <Message title="Confirming your payment…"><KeepChecking /></Message>
}
