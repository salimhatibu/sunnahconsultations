"use server"
import { releaseHold, requestBooking } from "@sc/db"
import { cleanEmail, cleanText, isZone } from "@sc/shared"
import { db, isHuman, NO_CARDS, NOT_HUMAN, stripe, throttled, TOO_MANY } from "@/lib/server"

export type Held = { error: string; taken?: boolean } | { paymentId: string; clientSecret: string; amount: number; holdExpiresAt: string }
export async function holdSession(form: FormData): Promise<Held> {
  const email = cleanEmail(form.get("email")), name = cleanText(form.get("name"), 100), startsAt = String(form.get("slot") ?? ""), zone = form.get("timezone")
  if (!startsAt) return { error: "Please choose a day and time." }
  if (!name) return { error: "Please enter your name." }
  if (!email) return { error: "Please enter a valid email address." }
  const s = stripe()
  if (!s) return { error: NO_CARDS }
  // Holds take a real slot off the calendar, so one visitor can only make a few.
  if (await throttled("hold", 12, 3600, { value: email, limit: 5 })) return { error: TOO_MANY }
  if (!(await isHuman(form))) return { error: NOT_HUMAN }
  try {
    const r = await requestBooking(await db(), s, { attendance: form.get("attendance") === "couple" ? "couple" : "individual", startsAt, name, email, timezone: isZone(zone) ? zone : "Europe/London" })
    if (r.ok) return { paymentId: r.paymentId, clientSecret: r.clientSecret, amount: r.amount, holdExpiresAt: r.holdExpiresAt }
    return r.reason === "taken" ? { error: "Someone has just taken that time. Please choose another.", taken: true } : { error: "Bookings aren’t open yet." }
  } catch (error) {
    console.error(JSON.stringify({ message: "hold failed", error: String(error) }))
    return { error: "We couldn’t start your booking. You haven’t been charged. Please try again." }
  }
}
export async function letGo(paymentId: string) {
  const s = stripe()
  if (s && /^pay_[a-f0-9]{32}$/.test(paymentId)) await releaseHold(await db(), s, paymentId).catch(() => {})
}
