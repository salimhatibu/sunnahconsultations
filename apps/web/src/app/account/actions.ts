"use server"
import { createCustomer, createSession, endSession, passwordProblem, resetPassword, sendAccountLink, signIn, verifyEmail } from "@sc/db"
import { cleanEmail, cleanText } from "@sc/shared"
import { redirect } from "next/navigation"
import { clearSession, db, getCustomer, isHuman, NOT_HUMAN, refused, sendSoon, sessionToken, setSession, site, throttled, TOO_MANY, type FormState } from "@/lib/server"

/** Only a path on this site, optionally with a class ticket. */
const safeNext = (value: unknown) => (typeof value === "string" && /^\/(?![/\\])[\w\-/]*(\?ticket=[\w-]+)?$/.test(value) ? value : "/account")

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const email = cleanEmail(form.get("email"))
  const password = form.get("password")
  if (!email || typeof password !== "string" || !password) return { error: "Please enter your email address and password." }
  const no = await refused(form, "sign-in", 60, 900, { value: email, limit: 8 })
  if (no) return { error: no }
  const d = await db()
  const me = await signIn(d, email, password.slice(0, 200))
  if (!me) return { error: "That email address and password don’t match." }
  await setSession(await createSession(d, me.id))
  redirect(safeNext(form.get("next")))
}
export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const email = cleanEmail(form.get("email")), name = cleanText(form.get("name"), 100), password = form.get("password")
  if (!email) return { error: "Please enter a valid email address." }
  if (!name) return { error: "Please enter your name." }
  const bad = passwordProblem(password)
  if (bad) return { error: bad }
  const no = await refused(form, "sign-up", 20, 3600, { value: email, limit: 5 })
  if (no) return { error: no }
  const d = await db()
  const me = await createCustomer(d, { email, name, password: password as string })
  if (!me) return { error: "There is already an account with that email address. Please sign in." }
  await setSession(await createSession(d, me.id))
  await sendAccountLink(d, "verify", email, site().url)
  sendSoon()
  redirect(safeNext(form.get("next")))
}
export async function signOutAction() {
  const token = await sessionToken()
  if (token) await endSession(await db(), token)
  await clearSession()
  redirect("/")
}
export async function forgotAction(_: FormState, form: FormData): Promise<FormState> {
  const email = cleanEmail(form.get("email"))
  if (!email) return { error: "Please enter a valid email address." }
  if (await throttled("forgot", 10, 3600)) return { error: TOO_MANY }
  if (!(await isHuman(form))) return { error: NOT_HUMAN }
  await sendAccountLink(await db(), "reset", email, site().url)
  sendSoon()
  return { ok: true, message: "If that address has an account, we’ve sent it a link to choose a new password. It works for one hour." }
}
export async function resetAction(_: FormState, form: FormData): Promise<FormState> {
  const bad = passwordProblem(form.get("password"))
  if (bad) return { error: bad }
  if (await throttled("reset", 20, 3600)) return { error: TOO_MANY }
  if (!(await resetPassword(await db(), String(form.get("token") ?? ""), String(form.get("password"))))) return { error: "That link has expired or has already been used. Please ask for a new one." }
  redirect("/account/sign-in?reset=1")
}
export async function verifyAction(form: FormData) {
  redirect(`/account/verify?done=${(await verifyEmail(await db(), String(form.get("token") ?? ""))) ? "1" : "0"}`)
}
export async function resendVerify() {
  const me = await getCustomer()
  if (me) { await sendAccountLink(await db(), "verify", me.email, site().url); sendSoon() }
  redirect("/account?sent=1")
}
