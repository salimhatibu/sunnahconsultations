import { newId, sanitizeHtml, slugify, whenText } from "@sc/shared"
import type { Book } from "./books.ts"
import type { Booking } from "./bookings.ts"
import { getClass, type LiveClass, type Registration } from "./classes.ts"
import { all, iso, isUniqueError, one, run, type D1 } from "./client.ts"
import { emailInsert } from "./email.ts"
import type { Order } from "./orders.ts"
import type { Site } from "./payments.ts"
import type { Chapter, Recording } from "./recordings.ts"
import type { Campaign, Subscriber } from "./audience.ts"

export const audit = (db: D1, actor: string, action: string, target = "") => run(db, `INSERT INTO audit_log VALUES (?1, ?2, ?3, ?4, ?5)`, newId("log"), actor, action, target, iso())
export type AuditRow = { id: string; actor: string; action: string; target: string; created_at: string }
export const listAudit = (db: D1, limit = 50) => all<AuditRow>(db, `SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?1`, limit)

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

/* ---- money ---- */
export type Earnings = { gross: number; refunds: number; net: number; sources: { purpose: "session" | "books" | "class"; net: number }[] }
/** Payments count on the day they were paid, and refunds on the day they were made. */
export async function earnings(db: D1, from: string, to: string): Promise<Earnings> {
  const [paid, back] = await Promise.all([
    all<{ purpose: string; total: number }>(db, `SELECT purpose, SUM(amount) AS total FROM payment WHERE paid_at >= ?1 AND paid_at < ?2 GROUP BY purpose`, from, to),
    all<{ purpose: string; total: number }>(db, `SELECT p.purpose, SUM(r.amount) AS total FROM refund r JOIN payment p ON p.id = r.payment_id WHERE r.created_at >= ?1 AND r.created_at < ?2 AND r.status NOT IN ('failed','canceled') GROUP BY p.purpose`, from, to),
  ])
  const sum = (rows: { purpose: string; total: number }[], purpose?: string) => rows.filter((r) => !purpose || r.purpose === purpose).reduce((n, r) => n + r.total, 0)
  return { gross: sum(paid), refunds: sum(back), net: sum(paid) - sum(back), sources: (["session", "books", "class"] as const).map((purpose) => ({ purpose, net: sum(paid, purpose) - sum(back, purpose) })) }
}
export type LedgerRow = { at: string; kind: "Payment" | "Refund"; purpose: string; name: string; email: string; amount: number; reference: string | null }
export const ledger = (db: D1, from: string, to: string) => all<LedgerRow>(db,
  `SELECT paid_at AS at, 'Payment' AS kind, purpose, name, email, amount, intent_id AS reference FROM payment WHERE paid_at >= ?1 AND paid_at < ?2
   UNION ALL SELECT r.created_at, 'Refund', p.purpose, p.name, p.email, -r.amount, r.id FROM refund r JOIN payment p ON p.id = r.payment_id WHERE r.created_at >= ?1 AND r.created_at < ?2 AND r.status NOT IN ('failed','canceled') ORDER BY 1`, from, to)
/** Payments someone needs to look at: wrong amounts, and refunds that haven't gone through. */
export const paymentProblems = (db: D1) => all<{ id: string; name: string; email: string; amount: number; problem: string | null; refund_due: number; refunded_amount: number }>(db, `SELECT id, name, email, amount, problem, refund_due, refunded_amount FROM payment WHERE problem IS NOT NULL OR refund_due > refunded_amount ORDER BY created_at DESC LIMIT 20`)

/* ---- lists ---- */
export type BookingFilter = { q?: string; when?: "upcoming" | "past" | "all"; attendance?: string; status?: string; from?: string; to?: string }
export const listBookings = (db: D1, f: BookingFilter = {}, limit = 200) => all<Booking>(db,
  `SELECT * FROM booking WHERE status NOT IN ('held','expired') AND (?1 = '' OR name LIKE ?2 ESCAPE '\\' OR email LIKE ?2 ESCAPE '\\')
     AND (?3 = 'all' OR (?3 = 'upcoming' AND ends_at >= ?4) OR (?3 = 'past' AND ends_at < ?4)) AND (?5 = '' OR attendance = ?5) AND (?6 = '' OR status = ?6)
     AND (?8 = '' OR starts_at >= ?8) AND (?9 = '' OR starts_at < ?9)
   ORDER BY CASE WHEN ?3 = 'upcoming' THEN starts_at END, starts_at DESC LIMIT ?7`,
  f.q ?? "", like(f.q ?? ""), f.when ?? "all", iso(), f.attendance ?? "", f.status ?? "", limit, f.from ?? "", f.to ?? "")
export type OrderRow = Order & { books: string }
export const listOrders = (db: D1, f: { q?: string; from?: string; to?: string; status?: string; book?: string } = {}, limit = 200) => all<OrderRow>(db,
  `SELECT o.*, (SELECT GROUP_CONCAT(title, ', ') FROM order_item WHERE order_id = o.id) AS books FROM customer_order o
    WHERE (?1 = '' OR o.name LIKE ?2 ESCAPE '\\' OR o.email LIKE ?2 ESCAPE '\\' OR CAST(o.number AS TEXT) = LTRIM(?1, '#')) AND (?3 = '' OR o.created_at >= ?3) AND (?4 = '' OR o.created_at < ?4)
      AND (?5 = '' OR o.status = ?5 OR (?5 = 'to-send' AND o.fulfilment IN ('unfulfilled','printing'))) AND (?6 = '' OR EXISTS (SELECT 1 FROM order_item i WHERE i.order_id = o.id AND i.book_id = ?6))
    ORDER BY o.number DESC LIMIT ?7`, f.q ?? "", like(f.q ?? ""), f.from ?? "", f.to ?? "", f.status ?? "", f.book ?? "", limit)
export const listSubscribers = (db: D1, f: { q?: string; source?: string; status?: string } = {}, limit = 500) => all<Subscriber>(db,
  `SELECT * FROM subscriber WHERE (?1 = '' OR name LIKE ?2 ESCAPE '\\' OR email LIKE ?2 ESCAPE '\\') AND (?3 = '' OR source = ?3) AND (?4 = '' OR status = ?4) ORDER BY created_at DESC LIMIT ?5`, f.q ?? "", like(f.q ?? ""), f.source ?? "", f.status ?? "", limit)
export async function audienceStats(db: D1, month: string) {
  const row = await one<{ active: number; fresh: number; campaigns: number; sent: number; opened: number }>(db,
    `SELECT (SELECT COUNT(*) FROM subscriber WHERE status = 'active') AS active, (SELECT COUNT(*) FROM subscriber WHERE status = 'active' AND confirmed_at >= ?1) AS fresh,
      (SELECT COUNT(*) FROM campaign WHERE status = 'sent') AS campaigns, (SELECT COUNT(*) FROM email_log WHERE campaign_id IS NOT NULL AND status = 'sent') AS sent,
      (SELECT COUNT(*) FROM email_log WHERE campaign_id IS NOT NULL AND status = 'sent' AND opened_at IS NOT NULL) AS opened`, month)
  return row as NonNullable<typeof row>
}
export const listClassesAdmin = (db: D1, tab: "upcoming" | "past" | "drafts") => all<LiveClass>(db,
  `SELECT c.*, (SELECT COUNT(*) FROM class_registration r WHERE r.class_id = c.id AND r.status = 'registered') AS taken FROM live_class c
    WHERE c.status IN (${tab === "upcoming" ? "'announced','scheduled','live'" : tab === "past" ? "'ended','cancelled'" : "'draft'"}) ORDER BY c.status <> 'live', c.starts_at IS NULL, c.starts_at ${tab === "past" ? "DESC" : ""}, c.created_at`)
export const listRegistrations = (db: D1, classId: string) => all<Registration>(db, `SELECT * FROM class_registration WHERE class_id = ?1 AND status = 'registered' ORDER BY created_at`, classId)
export type Tab = "published" | "draft" | "archived"
const TAB = `((?1 = 'archived' AND archived_at IS NOT NULL) OR (archived_at IS NULL AND status = ?1))`
export type BookRow = Book & { archived_at: string | null; sold: number }
export const listBooksAdmin = (db: D1, tab: Tab, month: string) => all<BookRow>(db,
  `SELECT b.*, (SELECT COALESCE(SUM(i.quantity), 0) FROM order_item i JOIN customer_order o ON o.id = i.order_id WHERE i.book_id = b.id AND i.revoked_at IS NULL AND o.created_at >= ?2) AS sold FROM book b WHERE ${TAB} ORDER BY sort, created_at`, tab, month)
export const listRecordingsAdmin = (db: D1, tab: Tab) => all<Recording & { archived_at: string | null }>(db, `SELECT * FROM recording WHERE ${TAB} ORDER BY sort, created_at DESC`, tab)
/** How many rows sit behind each tab. */
export const tabCounts = async (db: D1, table: "book" | "recording") => (await one<Record<Tab, number>>(db,
  `SELECT COUNT(*) FILTER (WHERE archived_at IS NULL AND status = 'published') AS published, COUNT(*) FILTER (WHERE archived_at IS NULL AND status = 'draft') AS draft, COUNT(*) FILTER (WHERE archived_at IS NOT NULL) AS archived FROM ${table}`)) as Record<Tab, number>
export const classCounts = async (db: D1) => (await one<{ upcoming: number; past: number; drafts: number }>(db,
  `SELECT COUNT(*) FILTER (WHERE status IN ('announced','scheduled','live')) AS upcoming, COUNT(*) FILTER (WHERE status IN ('ended','cancelled')) AS past, COUNT(*) FILTER (WHERE status = 'draft') AS drafts FROM live_class`)) as { upcoming: number; past: number; drafts: number }
export const getBook = (db: D1, id: string) => one<BookRow>(db, `SELECT *, 0 AS sold FROM book WHERE id = ?1`, id)
export const getRecording = (db: D1, id: string) => one<Recording & { archived_at: string | null }>(db, `SELECT * FROM recording WHERE id = ?1`, id)
export const archive = (db: D1, table: "book" | "recording", id: string, away: boolean) => run(db, `UPDATE ${table} SET archived_at = ?2, status = 'draft', updated_at = ?3 WHERE id = ?1`, id, away ? iso() : null, iso())

/* ---- saving ---- */
export class SaveError extends Error {}

/** Creates or updates one row. Column names come from this file only, never from a form. */
async function save(db: D1, table: "book" | "live_class" | "recording" | "series", prefix: string, id: string | null, title: string, values: Record<string, unknown>): Promise<string> {
  const cols = Object.keys(values), at = iso()
  if (id) {
    if (!(await run(db, `UPDATE ${table} SET ${cols.map((c, i) => `${c} = ?${i + 2}`).join(", ")}, updated_at = ?${cols.length + 2} WHERE id = ?1`, id, ...Object.values(values), at))) throw new SaveError("That item no longer exists.")
    return id
  }
  const made = newId(prefix), base = slugify(title) || prefix
  for (const slug of [base, `${base}-${made.slice(-5)}`]) {
    try {
      await run(db, `INSERT INTO ${table} (id, slug, created_at, updated_at, ${cols.join(", ")}) VALUES (?1, ?2, ?3, ?3, ${cols.map((_, i) => `?${i + 4}`).join(", ")})`, made, slug, at, ...Object.values(values))
      return made
    } catch (error) { if (!isUniqueError(error)) throw error }
  }
  throw new SaveError("Please choose a different title.")
}

export type BookInput = Pick<Book, "title" | "summary" | "description" | "pages" | "cover_key" | "cover_colour" | "digital_price" | "pdf_key" | "print_price" | "print_supply" | "stock" | "lulu_package_id" | "lulu_cover_key" | "lulu_interior_key"> & { digital: boolean; print: boolean }
export async function saveBook(db: D1, id: string | null, b: BookInput, publish: boolean): Promise<string> {
  if (!b.title) throw new SaveError("Please enter a title.")
  if (publish) {
    if (!b.digital && !b.print) throw new SaveError("Choose at least one way to sell this book.")
    if (b.digital && b.digital_price === null) throw new SaveError("Set a price for reading online. Enter 0 to make it free.")
    if (b.digital && !b.pdf_key) throw new SaveError("Upload the PDF before publishing.")
    if (b.print && b.print_price === null) throw new SaveError("Set a price for the printed copy.")
    if (b.print && b.print_supply === "lulu" && !(b.lulu_package_id && b.lulu_cover_key && b.lulu_interior_key && b.pages)) throw new SaveError("Lulu needs the print cover and the print pages.")
  }
  const { digital, print, ...rest } = b
  return save(db, "book", "book", id, b.title, { ...rest, description: sanitizeHtml(b.description), digital_enabled: digital ? 1 : 0, print_enabled: print ? 1 : 0, status: publish ? "published" : "draft", ...(publish ? { archived_at: null, is_sample: 0 } : {}) })
}

export type ClassInput = Pick<LiveClass, "title" | "summary" | "description" | "poster_key" | "starts_at" | "duration_min" | "access" | "seat_limit" | "price"> & { email_on_publish: boolean; remind: boolean }
export async function saveClass(db: D1, id: string | null, c: ClassInput, mode: "draft" | "announce" | "schedule", site: Site): Promise<string> {
  if (!c.title) throw new SaveError("Please enter a title.")
  if (mode === "schedule" && !c.starts_at) throw new SaveError("Choose a date and time.")
  const before = id ? await getClass(db, id) : null
  if (id && !before) throw new SaveError("That class no longer exists.")
  if (before && ["live", "ended", "cancelled"].includes(before.status)) throw new SaveError("This class can’t be changed any more.")
  const moved = before?.status === "scheduled" && before.starts_at !== c.starts_at
  if (mode === "schedule" && (!before || before.status !== "scheduled" || moved) && new Date(c.starts_at as string).getTime() < Date.now()) throw new SaveError("That date and time have already passed.")
  const people = before ? await listRegistrations(db, before.id) : []
  if (mode !== "schedule" && people.length) throw new SaveError("People have registered for this class. Move it to another date, or cancel it so they are told.")
  const { email_on_publish, remind, ...rest } = c
  const saved = await save(db, "live_class", "cls", id, c.title, { ...rest, email_on_publish: email_on_publish ? 1 : 0, remind: remind ? 1 : 0, status: mode === "draft" ? "draft" : mode === "announce" ? "announced" : "scheduled", ...(moved ? { reminded_at: null } : {}) })
  if (moved) for (let i = 0; i < people.length; i += 40) await db.batch(people.slice(i, i + 40).map((p) => emailInsert(db, { to: p.email, kind: "class", subject: `New time: ${c.title}`, dedupeKey: `class-moved:${p.id}:${c.starts_at}`, content: { heading: "Your class has a new time.", paragraphs: [`Assalamu alaykum ${p.name},`, `“${c.title}” has moved. Your personal link stays the same.`], rows: [["New time", whenText(c.starts_at as string)]], action: { label: "Open the class", url: `${site.url}/live/${p.join_token}` } } })))
  return saved
}

export type RecordingInput = Pick<Recording, "title" | "description" | "category" | "thumb_key" | "visibility" | "class_id"> & Partial<Pick<Recording, "section" | "series_id" | "episode" | "speaker">> & { in_library: boolean; chapters: Chapter[] }
export async function saveRecording(db: D1, id: string | null, r: RecordingInput, publish: boolean): Promise<string> {
  if (!r.title) throw new SaveError("Please enter a title.")
  // A Duroos lesson is free to everyone and belongs to no class. A class recording belongs to no series.
  if (r.section === "duroos") r = { ...r, visibility: "public", class_id: null, in_library: true }
  else if (r.section === "class") r = { ...r, series_id: null, episode: null }
  if (publish) {
    const now = id ? await getRecording(db, id) : null
    if (!now?.video_key) throw new SaveError("Upload the recording before publishing.")
    if (r.visibility === "attendees" && !r.class_id) throw new SaveError("Choose which class’s attendees can watch.")
  }
  const { chapters, in_library, ...rest } = r
  const saved = await save(db, "recording", "rec", id, r.title, { ...rest, in_library: in_library ? 1 : 0, status: publish ? "published" : "draft", ...(publish ? { archived_at: null, is_sample: 0 } : {}) })
  if (publish) await run(db, `UPDATE recording SET published_at = COALESCE(published_at, ?2) WHERE id = ?1`, saved, iso())
  await db.batch([db.prepare(`DELETE FROM recording_chapter WHERE recording_id = ?1`).bind(saved), ...chapters.map((c) => db.prepare(`INSERT OR REPLACE INTO recording_chapter VALUES (?1, ?2, ?3)`).bind(saved, c.start_s, c.title))])
  return saved
}

export type SeriesInput = { title: string; description: string; cover_key: string | null }
export async function saveSeries(db: D1, id: string | null, s: SeriesInput): Promise<string> {
  if (!s.title) throw new SaveError("Please give the series a name.")
  return save(db, "series", "ser", id, s.title, s)
}

export type CampaignInput = { subject: string; preview: string; body_html: string }
export async function saveCampaign(db: D1, id: string | null, c: CampaignInput, sendAt: string | null): Promise<string> {
  if (!c.subject) throw new SaveError("Please enter a subject.")
  const body = sanitizeHtml(c.body_html)
  if (sendAt && !body.replace(/<[^>]*>/g, "").trim()) throw new SaveError("Please write your message.")
  const made = id ?? newId("camp"), at = iso()
  // Once sending has begun, the text is fixed: everyone gets the same email.
  const n = id
    ? await run(db, `UPDATE campaign SET subject = ?2, preview = ?3, body_html = ?4, status = ?5, send_at = ?6, updated_at = ?7 WHERE id = ?1 AND status IN ('draft','scheduled')`, id, c.subject, c.preview, body, sendAt ? "scheduled" : "draft", sendAt, at)
    : await run(db, `INSERT INTO campaign (id, subject, preview, body_html, status, send_at, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)`, made, c.subject, c.preview, body, sendAt ? "scheduled" : "draft", sendAt, at)
  if (!n) throw new SaveError("This email has already started sending.")
  return made
}
export const listCampaigns = (db: D1) => all<Campaign & { recipients: number }>(db, `SELECT c.*, (SELECT COUNT(*) FROM email_log e WHERE e.campaign_id = c.id) AS recipients FROM campaign c ORDER BY c.updated_at DESC LIMIT 50`)
export const getCampaign = (db: D1, id: string) => one<Campaign>(db, `SELECT * FROM campaign WHERE id = ?1`, id)

/** Takes one person off a class. Anyone who paid is refunded, and their link stops working. */
export async function removeRegistration(db: D1, classId: string, id: string): Promise<string | null | false> {
  const reg = await one<Registration>(db, `SELECT * FROM class_registration WHERE id = ?1 AND class_id = ?2`, id, classId)
  if (!reg || !(await run(db, `UPDATE class_registration SET status = 'cancelled' WHERE id = ?1 AND status = 'registered'`, id))) return false
  if (reg.payment_id) await run(db, `UPDATE payment SET refund_due = amount, refund_reason = 'Removed from class' WHERE id = ?1`, reg.payment_id)
  return reg.payment_id
}
export type EmailRow = { id: string; kind: string; recipient: string; subject: string; html: string | null; status: string; error: string | null; created_at: string; sent_at: string | null }
export const listEmails = (db: D1, f: { q?: string; status?: string }) => all<EmailRow>(db, `SELECT id, kind, recipient, subject, NULL AS html, status, error, created_at, sent_at FROM email_log WHERE (?1 = '' OR recipient LIKE ?2 ESCAPE '\\' OR subject LIKE ?2 ESCAPE '\\') AND (?3 = '' OR status = ?3) ORDER BY created_at DESC LIMIT 200`, f.q ?? "", like(f.q ?? ""), f.status ?? "")
export const getEmail = (db: D1, id: string) => one<EmailRow>(db, `SELECT * FROM email_log WHERE id = ?1`, id)
export type FaqRow = { id: string; question: string; answer: string; sort: number; active: number }
export const listAllFaqs = (db: D1) => all<FaqRow>(db, `SELECT * FROM faq ORDER BY sort, id`)
