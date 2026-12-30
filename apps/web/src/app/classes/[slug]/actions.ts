"use server"
import { registerForClass } from "@sc/db"
import { cleanEmail, cleanText } from "@sc/shared"
import { db, isHuman, NOT_HUMAN, sendSoon, site, stripe, throttled, TOO_MANY } from "@/lib/server"

export type Registered = { error: string } | { message: string } | { link: string } | { paymentId: string; clientSecret: string; amount: number }
export async function registerAction(form: FormData): Promise<Registered> {
  const email = cleanEmail(form.get("email")), name = cleanText(form.get("name"), 100)
  if (!name) return { error: "Please enter your name." }
  if (!email) return { error: "Please enter a valid email address." }
  if (await throttled("register", 60, 3600, { value: email, limit: 8 })) return { error: TOO_MANY }
  if (!(await isHuman(form))) return { error: NOT_HUMAN }
  try {
    const r = await registerForClass(await db(), stripe(), String(form.get("class")), { name, email }, site())
    sendSoon()
    if (r.state === "registered") return { link: `/live/${r.token}` }
    if (r.state === "pay") return { paymentId: r.paymentId, clientSecret: r.clientSecret, amount: r.amount }
    if (r.state === "already") return { message: "You’re already registered. We’ve emailed your personal link again." }
    return { error: r.state === "full" ? "Sorry, the last place has just been taken." : "Registration is closed for this class." }
  } catch (error) {
    console.error(JSON.stringify({ message: "registration failed", error: String(error) }))
    return { error: "We couldn’t register you. You haven’t been charged. Please try again." }
  }
}
