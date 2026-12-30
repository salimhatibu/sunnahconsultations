import { newId } from "@sc/shared"
import { iso, isUniqueError, one, run, type D1 } from "./client.ts"
import { hashPassword, randomToken, sha256, verifyPassword } from "./crypto.ts"
import { queueEmail } from "./email.ts"

const DAY = 86_400_000
export type Customer = { id: string; email: string; name: string; emailVerifiedAt: string | null }
const FIELDS = `c.id, c.email, c.name, c.email_verified_at AS emailVerifiedAt`

export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length < 10) return "Use at least 10 characters for your password."
  return password.length > 200 ? "Use fewer than 200 characters for your password." : null
}

export const customerByEmail = (db: D1, email: string) => one<Customer>(db, `SELECT ${FIELDS} FROM customer c WHERE c.email = ?1`, email)

export async function createCustomer(db: D1, input: { email: string; name: string; password: string }): Promise<Customer | null> {
  const id = newId("cus")
  try {
    await run(db, `INSERT INTO customer (id, email, name, password_hash, created_at) VALUES (?1,?2,?3,?4,?5)`, id, input.email, input.name, await hashPassword(input.password), iso())
  } catch (error) {
    if (isUniqueError(error)) return null
    throw error
  }
  return { id, email: input.email, name: input.name, emailVerifiedAt: null }
}

export async function signIn(db: D1, email: string, password: string): Promise<Customer | null> {
  const row = await one<Customer & { hash: string }>(db, `SELECT ${FIELDS}, c.password_hash AS hash FROM customer c WHERE c.email = ?1`, email)
  if (!(await verifyPassword(password, row?.hash ?? null)) || !row) return null
  return { id: row.id, email: row.email, name: row.name, emailVerifiedAt: row.emailVerifiedAt }
}

export async function createSession(db: D1, customerId: string): Promise<string> {
  const token = randomToken()
  await db.batch([
    db.prepare(`DELETE FROM customer_session WHERE expires_at <= ?1`).bind(iso()),
    db.prepare(`INSERT INTO customer_session (token_hash, customer_id, expires_at, created_at) VALUES (?1,?2,?3,?4)`).bind(await sha256(token), customerId, iso(Date.now() + 30 * DAY), iso()),
  ])
  return token
}

export async function customerForSession(db: D1, token: string | undefined): Promise<Customer | null> {
  if (!token) return null
  return one<Customer>(db, `SELECT ${FIELDS} FROM customer_session s JOIN customer c ON c.id = s.customer_id WHERE s.token_hash = ?1 AND s.expires_at > ?2`, await sha256(token), iso())
}

export const endSession = async (db: D1, token: string) => void (await run(db, `DELETE FROM customer_session WHERE token_hash = ?1`, await sha256(token)))

const LINKS = {
  verify: { ms: DAY, path: "/account/verify", subject: "Confirm your email address", text: "Please confirm this is your email address.", label: "Confirm email" },
  reset: { ms: 3_600_000, path: "/account/reset", subject: "Reset your password", text: "Use this link within one hour to choose a new password. If you didn't ask for it, you can ignore this email.", label: "Choose a new password" },
} as const

/** Emails a one-time link. Says nothing about whether the address has an account. */
export async function sendAccountLink(db: D1, purpose: "verify" | "reset", email: string, siteUrl: string): Promise<void> {
  const customer = await customerByEmail(db, email)
  if (!customer || (purpose === "verify" && customer.emailVerifiedAt)) return
  const recent = await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM email_token WHERE customer_id = ?1 AND purpose = ?2 AND created_at > ?3`, customer.id, purpose, iso(Date.now() - 3_600_000))
  if ((recent?.n ?? 0) >= 3) return
  const token = randomToken()
  const link = LINKS[purpose]
  await run(db, `INSERT INTO email_token (token_hash, customer_id, purpose, expires_at, created_at) VALUES (?1,?2,?3,?4,?5)`, await sha256(token), customer.id, purpose, iso(Date.now() + link.ms), iso())
  await queueEmail(db, { to: customer.email, subject: link.subject, kind: purpose, content: { heading: link.subject, paragraphs: [`Assalamu alaykum ${customer.name},`, link.text], action: { label: link.label, url: `${siteUrl}${link.path}?token=${token}` } } })
}

/** Uses a link once. Null when it is unknown, used or expired. */
async function takeToken(db: D1, purpose: string, token: string): Promise<string | null> {
  const hash = await sha256(token)
  if (!(await run(db, `UPDATE email_token SET used_at = ?3 WHERE token_hash = ?1 AND purpose = ?2 AND used_at IS NULL AND expires_at > ?3`, hash, purpose, iso()))) return null
  return (await one<{ id: string }>(db, `SELECT customer_id AS id FROM email_token WHERE token_hash = ?1`, hash))?.id ?? null
}

export async function verifyEmail(db: D1, token: string): Promise<boolean> {
  const id = await takeToken(db, "verify", token)
  if (id) await run(db, `UPDATE customer SET email_verified_at = COALESCE(email_verified_at, ?2) WHERE id = ?1`, id, iso())
  return Boolean(id)
}

/** Sets a new password and signs out every device. */
export async function resetPassword(db: D1, token: string, password: string): Promise<boolean> {
  const id = await takeToken(db, "reset", token)
  if (!id) return false
  await db.batch([
    db.prepare(`UPDATE customer SET password_hash = ?2, email_verified_at = COALESCE(email_verified_at, ?3) WHERE id = ?1`).bind(id, await hashPassword(password), iso()),
    db.prepare(`DELETE FROM customer_session WHERE customer_id = ?1`).bind(id),
    db.prepare(`UPDATE email_token SET used_at = ?2 WHERE customer_id = ?1 AND purpose = 'reset' AND used_at IS NULL`).bind(id, iso()),
  ])
  return true
}
