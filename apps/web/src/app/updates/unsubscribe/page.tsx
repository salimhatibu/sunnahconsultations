import type { Metadata } from "next"
import { Message } from "@/components/page"
import { stopUpdates } from "../actions"

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } }
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string; done?: string }> }) {
  const { token = "", done } = await searchParams
  if (done === "1") return <Message title="You’ve been unsubscribed." text="You won’t receive any more email updates. Messages about your own bookings and orders will still reach you." link={["/", "Go to the home page"]} />
  if (done || !token) return <Message title="That link isn’t valid." text="Please use the unsubscribe link at the bottom of one of our emails." link={["/", "Go to the home page"]} />
  return <Message title="Stop email updates?" text="You can sign up again whenever you like."><form action={stopUpdates}><input type="hidden" name="token" value={token} /><button className="btn">Unsubscribe</button></form></Message>
}
