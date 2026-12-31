"use server"
import { confirmSubscriber, subscribe, unsubscribe } from "@sc/db"
import { cleanEmail, cleanText } from "@sc/shared"
import { redirect } from "next/navigation"
import { db, isHuman, NOT_HUMAN, sendSoon, site, throttled, TOO_MANY, type FormState } from "@/lib/server"

export async function joinUpdates(_: FormState, form: FormData): Promise<FormState> {
  const email = cleanEmail(form.get("email"))
  const name = cleanText(form.get("name"), 100)
  if (!name) return { error: "Please enter your name." }
  if (!email) return { error: "Please enter a valid email address." }
  if (await throttled("updates", 20, 3600, { value: email, limit: 4 })) return { error: TOO_MANY }
  if (!(await isHuman(form))) return { error: NOT_HUMAN }
  await subscribe(await db(), { email, name, source: form.get("source") === "class" ? "class page" : "website" }, site())
  sendSoon()
  return { ok: true, message: "Thank you. Please open the email we’ve sent you and confirm your address." }
}

export async function confirmUpdates(form: FormData) {
  const ok = await confirmSubscriber(await db(), String(form.get("token") ?? ""))
  redirect(`/updates/confirm?done=${ok ? "1" : "0"}`)
}
export async function stopUpdates(form: FormData) {
  const ok = await unsubscribe(await db(), String(form.get("token") ?? ""))
  redirect(`/updates/unsubscribe?done=${ok ? "1" : "0"}`)
}
