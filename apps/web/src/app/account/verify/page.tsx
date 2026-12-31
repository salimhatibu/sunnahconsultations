import type { Metadata } from "next"
import { Message } from "@/components/page"
import { verifyAction } from "../actions"

export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer" }
export default async function Verify({ searchParams }: { searchParams: Promise<{ token?: string; done?: string }> }) {
  const { token = "", done } = await searchParams
  if (done === "1") return <Message title="Your email address is confirmed." link={["/account", "Go to your books"]} />
  if (done || !token) return <Message title="That link has expired." text="Sign in to ask for a new one." link={["/account", "Go to your account"]} />
  return <Message title="Confirm your email address."><form action={verifyAction}><input type="hidden" name="token" value={token} /><button className="btn">Confirm</button></form></Message>
}
