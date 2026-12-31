import { newId } from "@sc/shared"
import type { Address } from "./books.ts"
import { all, iso, isUniqueError, one, run, type D1 } from "./client.ts"
import { hmac, safeEqual, toHex } from "./crypto.ts"
import { getOrder, markShipped } from "./orders.ts"
import type { Site } from "./payments.ts"

export type LuluAddress = { name: string; street1: string; street2?: string; city: string; state_code?: string; country_code: string; postcode: string; phone_number: string }
export type LuluJob = {
  id: number; status: { name: string; message?: string }
  line_items: { title: string; status?: { name: string; messages?: Record<string, unknown> }; tracking_id?: string | null; tracking_urls?: string[] | null }[]
}
export type Lulu = {
  cost(input: { items: { pod_package_id: string; quantity: number; page_count: number }[]; address: LuluAddress }): Promise<{ total: string; currency: string }>
  createJob(input: { externalId: string; email: string; address: LuluAddress; items: { title: string; quantity: number; pod_package_id: string; cover: string; interior: string }[] }): Promise<LuluJob>
  getJob(id: number): Promise<LuluJob>
  /** The exact size, in points, of the cover file for a book. */
  coverSize(podPackageId: string, pages: number): Promise<{ width: number; height: number }>
}
/** Lulu answered and said no, so nothing was ordered. Any other failure leaves that unknown. */
export class LuluRefusal extends Error {}

export function luluClient(c: { key: string; secret: string; live: boolean; base?: string }): Lulu {
  const root = c.base || (c.live ? "https://api.lulu.com" : "https://api.sandbox.lulu.com")
  let token: { value: string; until: number } | null = null
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!token || Date.now() > token.until) {
      const res = await fetch(`${root}/auth/realms/glasstree/protocol/openid-connect/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", authorization: `Basic ${btoa(`${c.key}:${c.secret}`)}` }, body: "grant_type=client_credentials", signal: AbortSignal.timeout(15_000) })
      if (!res.ok) throw new LuluRefusal(`Lulu sign-in failed (${res.status}).`)
      const json = (await res.json()) as { access_token: string; expires_in: number }
      token = { value: json.access_token, until: Date.now() + (json.expires_in - 60) * 1000 }
    }
    const res = await fetch(`${root}${path}`, { method, headers: { authorization: `Bearer ${token.value}`, "content-type": "application/json" }, signal: AbortSignal.timeout(30_000), ...(body ? { body: JSON.stringify(body) } : {}) })
    if (res.ok) return (await res.json()) as T
    const text = (await res.text()).slice(0, 400)
    throw res.status < 500 ? new LuluRefusal(`Lulu refused this (${res.status}): ${text}`) : new Error(`Lulu replied ${res.status}: ${text}`)
  }
  return {
    async cost({ items, address }) {
      const r = await call<{ total_cost_incl_tax: string; currency: string }>("POST", "/print-job-cost-calculations/", { line_items: items, shipping_address: address, shipping_option: "MAIL" })
      return { total: r.total_cost_incl_tax, currency: r.currency }
    },
    createJob: (i) => call("POST", "/print-jobs/", {
      external_id: i.externalId, contact_email: i.email, shipping_level: "MAIL", shipping_address: i.address,
      line_items: i.items.map((x) => ({ title: x.title, quantity: x.quantity, printable_normalization: { pod_package_id: x.pod_package_id, cover: { source_url: x.cover }, interior: { source_url: x.interior } } })),
    }),
    getJob: (id) => call("GET", `/print-jobs/${id}/`),
    async coverSize(podPackageId, pages) {
      const r = await call<{ width: string | number; height: string | number }>("POST", "/cover-dimensions/", { pod_package_id: podPackageId, interior_page_count: pages, unit: "pt" })
      return { width: Number(r.width), height: Number(r.height) }
    },
  }
}

export type PrintJob = { id: string; order_id: string; lulu_id: number | null; status: string; message: string | null; created_by: string; created_at: string; updated_at: string }
export const printJobFor = (db: D1, orderId: string) => one<PrintJob>(db, `SELECT * FROM print_job WHERE order_id = ?1`, orderId)

type PrintLine = { book_id: string; title: string; quantity: number; pages: number | null; lulu_package_id: string | null; lulu_cover_key: string | null; lulu_interior_key: string | null }
const linesFor = (db: D1, orderId: string) => all<PrintLine>(db, `SELECT i.book_id, i.title, i.quantity, b.pages, b.lulu_package_id, b.lulu_cover_key, b.lulu_interior_key FROM order_item i JOIN book b ON b.id = i.book_id WHERE i.order_id = ?1 AND i.format = 'print' AND i.supply = 'lulu' AND i.revoked_at IS NULL`, orderId)

async function prepare(db: D1, orderId: string) {
  const order = await getOrder(db, orderId)
  if (!order?.address || order.status === "refunded") throw new LuluRefusal("This order has nothing to print.")
  const lines = await linesFor(db, orderId)
  if (!lines.length) throw new LuluRefusal("This order has no books printed by Lulu.")
  const missing = lines.find((l) => !l.lulu_package_id || !l.lulu_cover_key || !l.lulu_interior_key || !l.pages)
  if (missing) throw new LuluRefusal(`“${missing.title}” needs its Lulu package, page count, cover file and inside file first.`)
  const a = JSON.parse(order.address) as Address
  const address: LuluAddress = { name: a.name, street1: a.line1, city: a.city, country_code: a.country, postcode: a.postcode, phone_number: a.phone, ...(a.line2 ? { street2: a.line2 } : {}), ...(a.region ? { state_code: a.region } : {}) }
  return { order, lines, address }
}
export async function quotePrint(db: D1, lulu: Lulu, orderId: string) {
  const { lines, address } = await prepare(db, orderId)
  return lulu.cost({ address, items: lines.map((l) => ({ pod_package_id: l.lulu_package_id as string, quantity: l.quantity, page_count: l.pages as number })) })
}

/** Orders the printing, which costs money, so it only runs when an admin presses the button. One job per order. */
export async function sendToLulu(db: D1, lulu: Lulu, orderId: string, actor: string, links: { site: Site; secret: string }): Promise<void> {
  const { order, lines, address } = await prepare(db, orderId)
  const id = newId("print"), at = iso()
  try {
    await run(db, `INSERT INTO print_job (id, order_id, status, created_by, created_at, updated_at) VALUES (?1, ?2, 'SENDING', ?3, ?4, ?4)`, id, orderId, actor, at)
  } catch (error) {
    if (isUniqueError(error)) throw new LuluRefusal("This order has already been sent to Lulu.")
    throw error
  }
  try {
    const link = (bookId: string, part: PrintPart) => printLink(links.site.url, links.secret, bookId, part)
    const items = await Promise.all(lines.map(async (l) => ({ title: l.title, quantity: l.quantity, pod_package_id: l.lulu_package_id as string, cover: await link(l.book_id, "cover"), interior: await link(l.book_id, "interior") })))
    const job = await lulu.createJob({ externalId: id, email: order.email, address, items })
    await db.batch([
      db.prepare(`UPDATE print_job SET lulu_id = ?2, status = ?3, updated_at = ?4 WHERE id = ?1`).bind(id, job.id, job.status.name, iso()),
      db.prepare(`UPDATE customer_order SET fulfilment = 'printing' WHERE id = ?1 AND fulfilment = 'unfulfilled'`).bind(orderId),
    ])
  } catch (error) {
    if (error instanceof LuluRefusal) await run(db, `DELETE FROM print_job WHERE id = ?1`, id)
    // The order may have reached Lulu. Keeping the record stops a second, paid-for copy.
    else await run(db, `UPDATE print_job SET status = 'UNKNOWN', message = 'We lost contact with Lulu. Check your Lulu account before trying again.' WHERE id = ?1`, id)
    throw error
  }
}
/** Clears a failed or uncertain job once the admin has checked Lulu, so the order can be sent again. */
export async function clearPrintJob(db: D1, orderId: string): Promise<boolean> {
  if (!(await run(db, `DELETE FROM print_job WHERE order_id = ?1 AND status IN ('UNKNOWN','REJECTED','CANCELED')`, orderId))) return false
  await run(db, `UPDATE customer_order SET fulfilment = 'unfulfilled' WHERE id = ?1 AND fulfilment = 'printing'`, orderId)
  return true
}
export async function syncPrintJob(db: D1, lulu: Lulu, luluId: number, site: Site): Promise<boolean> {
  const row = await one<PrintJob>(db, `SELECT * FROM print_job WHERE lulu_id = ?1`, luluId)
  if (!row) return false
  const job = await lulu.getJob(luluId)
  const problems = job.line_items.flatMap((i) => Object.entries(i.status?.messages ?? {}).filter(([k, v]) => k !== "info" && v).map(([, v]) => `${i.title}: ${typeof v === "string" ? v : JSON.stringify(v)}`))
  await run(db, `UPDATE print_job SET status = ?2, message = ?3, updated_at = ?4 WHERE id = ?1`, row.id, job.status.name, job.status.name === "REJECTED" ? problems.join("\n") || job.status.message || null : null, iso())
  if (job.status.name === "SHIPPED") {
    // If other books in the order come from our own shelf, the admin marks the whole order sent.
    const own = await one(db, `SELECT 1 AS x FROM order_item WHERE order_id = ?1 AND format = 'print' AND supply = 'stock' AND revoked_at IS NULL`, row.order_id)
    const line = job.line_items.find((i) => i.tracking_id)
    if (!own) await markShipped(db, row.order_id, "Lulu", line?.tracking_id ?? "", site)
  }
  return true
}
export async function syncPrintJobs(db: D1, lulu: Lulu, site: Site): Promise<number> {
  const open = await all<{ lulu_id: number }>(db, `SELECT lulu_id FROM print_job WHERE lulu_id IS NOT NULL AND status NOT IN ('SHIPPED','DELIVERED','REJECTED','CANCELED') AND updated_at < ?1 LIMIT 10`, iso(Date.now() - 6 * 3600_000))
  for (const j of open) await syncPrintJob(db, lulu, j.lulu_id, site)
  return open.length
}
export const verifyLulu = async (secret: string, body: string, signature: string | null) => Boolean(signature) && safeEqual(toHex(await hmac(secret, body)), (signature as string).toLowerCase())

export type PrintPart = "cover" | "interior"
const LINK_DAYS = 7
const sign = async (secret: string, bookId: string, part: string, until: number) => toHex(await hmac(secret, `print:${bookId}:${part}:${until}`))
/** Print files are private. Lulu gets a link to one file that stops working after a week. */
export async function printLink(siteUrl: string, secret: string, bookId: string, part: PrintPart, now = Date.now()): Promise<string> {
  const until = Math.floor(now / 1000) + LINK_DAYS * 86_400
  return `${siteUrl}/api/print/${bookId}/${part}?until=${until}&sig=${await sign(secret, bookId, part, until)}`
}
export async function checkPrintLink(secret: string, bookId: string, part: string, until: number, sig: string, now = Date.now()): Promise<boolean> {
  return (part === "cover" || part === "interior") && Number.isInteger(until) && until * 1000 > now && safeEqual(await sign(secret, bookId, part, until), sig)
}
