import type { Metadata } from "next"
import { Message } from "@/components/page"
import { confirmUpdates } from "../actions"

export const metadata: Metadata = { title: "Confirm email updates", robots: { index: false } }
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string; done?: string }> }) {
  const { token = "", done } = await searchParams
  if (done === "1") return <Message title="You’re on the list." text="We’ll email you when class dates are confirmed." link={["/classes", "See live classes"]} />
  if (done || !token) return <Message title="That link has expired." text="Please sign up again and we’ll send you a new one." link={["/classes#updates", "Sign up again"]} />
  return <Message title="Confirm your email updates." text="Press the button to start receiving class dates and updates."><form action={confirmUpdates}><input type="hidden" name="token" value={token} /><button className="btn">Yes, email me</button></form></Message>
}
