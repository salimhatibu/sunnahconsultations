import { one } from "@sc/db"
import type { Metadata } from "next"
import { KeepChecking } from "@/components/keep-checking"
import { Message } from "@/components/page"
import { db, settlePayment } from "@/lib/server"

export const metadata: Metadata = { title: "Your registration", robots: { index: false } }
export default async function Done({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ payment?: string }> }) {
  const { slug } = await params
  const { state, payment } = await settlePayment((await searchParams).payment ?? "")
  if (!payment || payment.purpose !== "class") return <Message title="We can’t find that registration." link={[`/classes/${slug}`, "Back to the class"]} />
  if (state === "mismatch") return <Message title="We need to check this payment." text="We’ve been told about it and will email you. Please don’t pay again." />
  if (payment.refund_due) return <Message title="We couldn’t keep your place." text="We’re refunding you in full." link={["/classes", "See other classes"]} />
  if (payment.status === "cancelled") return <Message title="That payment was cancelled." text="You haven’t been charged." link={[`/classes/${slug}`, "Try again"]} />
  const reg = await one<{ status: string; join_token: string }>(await db(), `SELECT status, join_token FROM class_registration WHERE id = ?1`, payment.ref_id)
  if (reg?.status === "registered") return <Message title="You’re registered." text="Keep your personal link safe. We’ve emailed it to you too." link={[`/live/${reg.join_token}`, "Open your class page"]} />
  return <Message title="Confirming your payment…"><KeepChecking /></Message>
}
