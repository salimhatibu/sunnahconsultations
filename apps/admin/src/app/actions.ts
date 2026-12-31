"use server"
import {
  archive, campaignContent, cancelClass, clearPrintJob, closeBooking, completeBooking, confirmBooking, endClass, getBooking, getClass, joinCall, luluFrom, markQuestion, markShipped,
  deleteSeries, deletePromotion, deleteReview, savePromotion, setReviewStatus, listAllSeries, payRefundDue, quotePrint, queueEmail, realtimeFrom, refundOrder, removeRegistration, run, saveBook, saveCampaign, saveClass, SaveError, saveRecording, saveSeries, saveSettings, sendToLulu, startClass, startClassRecording, stopClassRecording, unsubscribe,
  one, type Format, type Subscriber,
} from "@sc/db"
import { luluPackage } from "@sc/shared/print.ts"
import { cleanEmail, cleanLines, cleanText, gbp, isCountry, newId, parseDuration, parseGbp, renderEmail, safeHref, zonedToUtc } from "@sc/shared"
import type { FormState } from "@sc/ui/form"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { act, db, emailLive, env, field, key, requireAdmin, site, stripe } from "@/lib/server"

type Act = (state: FormState, form: FormData) => Promise<FormState>
const text = (f: FormData, name: string, max = 200) => cleanText(f.get(name), max)
const on = (f: FormData, name: string) => f.get(name) !== null
const fail = (message: string): never => { throw new SaveError(message) }
const needStripe = () => stripe() ?? fail("Stripe isn’t set up yet.")
const needRooms = () => realtimeFrom(process.env) ?? fail("Live video isn’t set up yet. Add the RealtimeKit keys first.")
function price(f: FormData, name: string, label: string): number | null {
  const raw = text(f, name, 20)
  if (!raw) return null
  const pence = parseGbp(raw)
  if (pence === null) fail(`Please enter ${label} like 12 or 12.50.`)
  // Stripe can't take less than 30p.
  if (pence && pence < 30) fail(`${label.charAt(0).toUpperCase()}${label.slice(1)} must be at least 30p.`)
  return pence
}
function whole(f: FormData, name: string, label: string, min: number, max: number): number | null {
  const raw = text(f, name, 12)
  if (!raw) return null
  const n = Number(raw)
  return Number.isInteger(n) && n >= min && n <= max ? n : fail(`${label} must be a whole number from ${min} to ${max}.`)
}
/** Date and time fields are UK time. */
function when(f: FormData, dayName: string, timeName: string): string | null {
  const day = text(f, dayName, 10), m = /^(\d{2}):(\d{2})$/.exec(text(f, timeName, 5))
  if (!day || !m) return null
  const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? zonedToUtc(day, Number(m[1]) * 60 + Number(m[2])) : null
  return at ? at.toISOString() : fail("That time doesn’t exist on that day, because the clocks change. Please choose another.")
}

/* ---- bookings ---- */
export const bookingAction: Act = async (_, f) => {
  const id = field(f, "id"), what = field(f, "do")
  const result = await act(`booking: ${what}`, id, async (d) => {
    if (what === "confirm") return (await confirmBooking(d, id, site())) ? "Confirmed. The client has been emailed their private link." : fail("This booking has already been dealt with.")
    if (what === "decline") return (await closeBooking(d, needStripe(), id, "declined", true, site())) ? "Declined and refunded in full." : fail("This booking has already been dealt with.")
    if (what === "cancel" || what === "cancel-keep") return (await closeBooking(d, needStripe(), id, "cancelled", what === "cancel", site())) ? (what === "cancel" ? "Cancelled and refunded in full." : "Cancelled without a refund.") : fail("This booking can’t be cancelled any more.")
    if (what === "complete") return (await completeBooking(d, id)) ? "Marked as completed." : fail("Only a confirmed session that has started can be completed.")
    if (what === "note") { await run(d, `UPDATE booking SET admin_note = ?2 WHERE id = ?1`, id, cleanLines(f.get("note"), 2000)); return "Note saved." }
    return fail("Unknown action.")
  })
  revalidatePath("/", "layout")
  return result
}
export async function openCall(id: string): Promise<{ token?: string; error?: string }> {
  let token: string | undefined
  const r = await act("joined a private call", id, async (d) => {
    const b = await getBooking(d, id)
    if (b?.status !== "confirmed") return fail("This session isn’t confirmed.")
    token = await joinCall(d, needRooms(), b, "coach", "Abu Ibrahim")
  })
  return r.error ? { error: r.error } : { token }
}
export const availabilityAction: Act = async (_, f) => {
  const r = await act("changed weekly availability", "", async (d) => {
    const rules: [number, number][] = []
    for (let day = 0; day < 7; day++) for (const t of new Set(text(f, `day${day}`, 400).split(/[\s,]+/).filter(Boolean))) {
      const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(t)
      if (!m) return fail(`“${t}” isn’t a time. Please write times like 09:00, 10:30.`)
      rules.push([day, Number(m[1]) * 60 + Number(m[2])])
    }
    await d.batch([d.prepare(`DELETE FROM availability_rule`), ...rules.map(([day, at]) => d.prepare(`INSERT OR IGNORE INTO availability_rule VALUES (?1, ?2)`).bind(day, at))])
    return "Weekly times saved."
  })
  revalidatePath("/availability")
  return r
}
export const blockAction: Act = async (_, f) => {
  const r = await act(field(f, "id") ? "removed time off" : "added time off", text(f, "first"), async (d) => {
    if (field(f, "id")) { await run(d, `DELETE FROM availability_block WHERE id = ?1`, field(f, "id")); return "Removed." }
    const first = text(f, "first", 10), last = text(f, "last", 10) || first
    if (!/^\d{4}-\d{2}-\d{2}$/.test(first) || !/^\d{4}-\d{2}-\d{2}$/.test(last) || last < first) return fail("Please choose a first day, and a last day that isn’t before it.")
    await run(d, `INSERT INTO availability_block VALUES (?1, ?2, ?3, ?4)`, newId("off"), first, last, text(f, "note"))
    return "Time off added. Sessions already booked on those days aren’t changed."
  })
  revalidatePath("/availability")
  return r
}

/* ---- classes ---- */
export const classAction: Act = async (_, f) => {
  let id = field(f, "id")
  const isNew = !id, mode = field(f, "mode")
  const r = await act(`class: ${mode}`, text(f, "title"), async (d) => {
    id = await saveClass(d, id || null, {
      title: text(f, "title", 120), summary: text(f, "summary", 160), description: cleanLines(f.get("description"), 4000), poster_key: key(f, "poster", "uploads/"), starts_at: when(f, "day", "time"), duration_min: whole(f, "duration", "Duration", 10, 360) ?? 60,
      access: field(f, "access") === "closed" ? "closed" : "open", seat_limit: whole(f, "seats", "Seat limit", 1, 5000), price: price(f, "price", "the price") ?? 0, email_on_publish: on(f, "announce"), remind: on(f, "remind"),
    }, mode === "schedule" ? "schedule" : mode === "announce" ? "announce" : "draft", site())
    return mode === "schedule" ? "Class scheduled and open on the website." : mode === "announce" ? "Shown on the website without a date." : "Draft saved."
  })
  revalidatePath("/", "layout")
  if (r.ok && isNew) redirect(`/classes/${id}?saved=1`)
  return r
}
export const classCancelAction: Act = async (_, f) => {
  const r = await act("cancelled a class", field(f, "id"), async (d) => {
    const c = await getClass(d, field(f, "id"))
    return (await cancelClass(d, c?.price ? needStripe() : stripe(), field(f, "id"))) ? "Cancelled. Everyone registered has been told, and anyone who paid is being refunded." : fail("Only an upcoming class can be cancelled.")
  })
  revalidatePath("/", "layout")
  return r
}
export const removePersonAction: Act = async (_, f) => {
  const r = await act("removed someone from a class", field(f, "reg"), async (d) => {
    const paid = await removeRegistration(d, field(f, "id"), field(f, "reg"))
    if (paid === false) return fail("That person is no longer registered.")
    if (paid) await payRefundDue(d, needStripe(), paid)
    return paid ? "Removed and refunded." : "Removed."
  })
  revalidatePath(`/classes/${field(f, "id")}`)
  return r
}
export async function enterStudio(id: string): Promise<{ token?: string; error?: string }> {
  let token: string | undefined
  const r = await act("started or rejoined a class", id, async (d) => { token = (await startClass(d, needRooms(), id, "Abu Ibrahim")) ?? fail("Only a scheduled class can be started.") })
  return r.error ? { error: r.error } : { token }
}
export async function studioAction(id: string, what: "end" | "record" | "stop"): Promise<FormState> {
  const r = await act(`class: ${what}`, id, async (d) => {
    const rt = needRooms()
    if (what === "end") await endClass(d, rt, id)
    else if (what === "stop") { await stopClassRecording(d, rt, id); return "Recording stopped. It will appear in Recordings as a draft once it has been processed." }
    else return (await startClassRecording(d, rt, id)) ? "Recording." : fail("This class is already being recorded.")
  })
  if (what === "end") revalidatePath("/", "layout")
  return r
}
export async function answerQuestion(classId: string, id: string, answered: boolean): Promise<void> {
  await markQuestion(await db(), classId, id, answered)
}

/* ---- recordings ---- */
export const recordingAction: Act = async (_, f) => {
  let id = field(f, "id")
  const isNew = !id, mode = field(f, "mode")
  const r = await act(`recording: ${mode}`, text(f, "title"), async (d) => {
    if (mode === "archive" || mode === "restore") { await archive(d, "recording", id, mode === "archive"); return mode === "archive" ? "Archived." : "Moved to drafts." }
    const chapters = cleanLines(f.get("chapters"), 6000).split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
      const m = /^(\S+)\s+(.+)$/.exec(line), at = m ? parseDuration(m[1]) : null
      return at === null || !m ? fail(`Please write each chapter like “04:20 Recognising hurt”. This line isn’t clear: “${line.slice(0, 60)}”`) : { start_s: at, title: m[2].slice(0, 120) }
    })
    const v = field(f, "visibility")
    const section = field(f, "section") === "duroos" ? "duroos" as const : "class" as const
    const newSeries = section === "duroos" ? text(f, "new_series", 120) : ""
    // Saving the form again must not start the same series twice.
    const series_id = newSeries ? (await listAllSeries(d)).find((s) => s.title.toLowerCase() === newSeries.toLowerCase())?.id ?? await saveSeries(d, null, { title: newSeries, description: "", cover_key: null }) : field(f, "series") || null
    id = await saveRecording(d, id || null, { section, series_id, episode: section === "duroos" ? whole(f, "episode", "The episode number", 1, 10000) : null, speaker: text(f, "speaker", 80), title: text(f, "title", 120), description: cleanLines(f.get("description"), 4000), category: text(f, "category", 60), thumb_key: key(f, "thumb", "uploads/"), visibility: v === "unlisted" || v === "attendees" ? v : "public", class_id: field(f, "class") || null, in_library: on(f, "library"), chapters }, mode === "publish")
    return mode === "publish" ? "Published." : "Draft saved."
  })
  revalidatePath("/recordings", "layout")
  if (r.ok && isNew) redirect(`/recordings/${id}?saved=1`)
  return r
}

export const seriesAction: Act = async (_, f) => {
  const id = field(f, "id"), remove = field(f, "mode") === "delete"
  const r = await act(remove ? "series: delete" : "series: save", text(f, "title", 120), async (d) => {
    if (remove) { await deleteSeries(d, id); return "Series deleted. Its lessons are kept as single lessons." }
    await saveSeries(d, id || null, { title: text(f, "title", 120), description: cleanLines(f.get("description"), 2000), cover_key: key(f, "cover", "uploads/") })
    return "Series saved."
  })
  revalidatePath("/recordings", "layout")
  return r
}

/* ---- books ---- */
/** The cover size Lulu wants for a book, or null when Lulu can't be asked. */
export async function coverNeeded(code: string, pages: number): Promise<{ width: number; height: number } | null> {
  await requireAdmin()
  const lulu = luluFrom(process.env)
  if (!lulu || !/^[0-9X.A-Z]{27,40}$/.test(code) || !Number.isInteger(pages)) return null
  return lulu.coverSize(code, pages).then((s) => (s.width > 0 && s.height > 0 ? s : null)).catch(() => null)
}
export const bookAction: Act = async (_, f) => {
  let id = field(f, "id")
  const isNew = !id, mode = field(f, "mode")
  const r = await act(`book: ${mode}`, text(f, "title"), async (d) => {
    if (mode === "archive" || mode === "restore") { await archive(d, "book", id, mode === "archive"); return mode === "archive" ? "Archived. People who bought it can still read it." : "Moved to drafts." }
    const colour = text(f, "colour", 7)
    // For Lulu the page count and the kind of book come from the print file itself.
    const supply = field(f, "supply") === "lulu" ? "lulu" as const : "stock" as const
    let pages = whole(f, "pages", "Pages", 1, 5000), lulu_package_id: string | null = null
    const trim = field(f, "trim"), printed = supply === "lulu" ? whole(f, "print_pages", "Print pages", 1, 5000) : null
    if (trim && printed) {
      const made = luluPackage(trim, { color: field(f, "lulu_color"), binding: field(f, "lulu_binding"), paper: field(f, "lulu_paper"), finish: field(f, "lulu_finish") }, printed)
      if ("error" in made) fail(made.error)
      else { lulu_package_id = made.code; pages = printed }
    }
    id = await saveBook(d, id || null, {
      title: text(f, "title", 120), summary: text(f, "summary", 240), description: field(f, "description").slice(0, 40_000), pages, cover_key: key(f, "cover", "uploads/"), cover_colour: /^#[0-9a-f]{6}$/i.test(colour) ? colour : "#691e32",
      digital: on(f, "digital"), digital_price: price(f, "digital_price", "the reading price"), pdf_key: key(f, "pdf", "books/"), print: on(f, "print"), print_price: price(f, "print_price", "the printed price"), print_supply: supply,
      stock: whole(f, "stock", "Copies in stock", 0, 100_000) ?? 0, lulu_package_id, lulu_cover_key: key(f, "lulu_cover", "books/"), lulu_interior_key: key(f, "lulu_interior", "books/"),
    }, mode === "publish")
    return mode === "publish" ? "Published in the bookshop." : "Draft saved."
  })
  revalidatePath("/books", "layout")
  if (r.ok && isNew) redirect(`/books/${id}?saved=1`)
  return r
}

/* ---- orders ---- */
export const orderAction: Act = async (_, f) => {
  const id = field(f, "id"), what = field(f, "do")
  const r = await act(`order: ${what}`, id, async (d, who) => {
    const lulu = () => luluFrom(process.env) ?? fail("Lulu isn’t set up yet. Add the Lulu keys first.")
    if (what === "refund") {
      const lines = f.getAll("line").map((l) => { const [bookId, format] = String(l).split("|"); return { bookId, format: format as Format } })
      return (await refundOrder(d, needStripe(), id, on(f, "all") ? "all" : lines, text(f, "reason") || "Refunded by admin")) ? "Refunded. Reading access has ended for refunded books." : fail("Nothing was refunded. Please choose what to refund, and check the order in Stripe.")
    }
    if (what === "ship") return (await markShipped(d, id, text(f, "carrier", 60), text(f, "tracking", 100), site())) ? "Marked as sent. The customer has been emailed." : fail("This order can’t be marked as sent.")
    if (what === "delivered") { await run(d, `UPDATE customer_order SET fulfilment = 'delivered' WHERE id = ?1 AND fulfilment = 'shipped'`, id); return "Marked as delivered." }
    if (what === "quote") { const c = await quotePrint(d, lulu(), id); return `Lulu will charge about ${c.total} ${c.currency}, including postage. Nothing has been ordered.` }
    if (what === "lulu") { await sendToLulu(d, lulu(), id, who, { site: site(), secret: process.env.PRINT_LINK_SECRET || fail("Set PRINT_LINK_SECRET first.") }); return "Sent to Lulu for printing." }
    if (what === "clear") return (await clearPrintJob(d, id)) ? "Cleared. You can send it to Lulu again." : fail("This print job is in progress, so it can’t be cleared.")
    return fail("Unknown action.")
  })
  revalidatePath("/orders", "layout")
  return r
}
export const retryRefundAction: Act = async (_, f) => {
  const r = await act("retried a refund", field(f, "id"), async (d) => (await payRefundDue(d, needStripe(), field(f, "id"))) ? "Refund sent." : fail("Stripe hasn’t accepted this refund. Please check it in Stripe."))
  revalidatePath("/")
  return r
}

/* ---- audience ---- */
export const subscriberAction: Act = async (_, f) => {
  const id = field(f, "id"), what = field(f, "do")
  const r = await act(`subscriber: ${what}`, id, async (d) => {
    const s = (await one<Subscriber>(d, `SELECT * FROM subscriber WHERE id = ?1`, id)) ?? fail("That subscriber no longer exists.")
    if (what === "delete") { await run(d, `DELETE FROM subscriber WHERE id = ?1`, id); return "Deleted." }
    await unsubscribe(d, s.unsubscribe_token)
    return "Unsubscribed. They won’t get any more updates."
  })
  revalidatePath("/subscribers", "layout")
  if (r.ok && what === "delete") redirect("/subscribers")
  return r
}
export const campaignAction: Act = async (_, f) => {
  let id = field(f, "id")
  const isNew = !id, mode = field(f, "mode")
  const c = { subject: text(f, "subject", 150), preview: text(f, "preview", 200), body_html: field(f, "body").slice(0, 100_000) }
  const r = await act(`newsletter: ${mode}`, c.subject, async (d, who) => {
    if (mode === "test") {
      if (!c.subject) return fail("Please enter a subject.")
      await queueEmail(d, { to: who.toLowerCase(), kind: "test", subject: `[Test] ${c.subject}`, content: campaignContent(c, `${site().url}/updates/unsubscribe`, site().url) })
      return emailLive() ? `A test is on its way to ${who}.` : "Email isn’t live yet, so the test is in the email log."
    }
    if (mode === "delete") { await run(d, `DELETE FROM campaign WHERE id = ?1 AND status = 'draft'`, id); return "Deleted." }
    const later = field(f, "timing") === "later"
    const at = mode !== "send" ? null : later ? when(f, "day", "time") ?? fail("Choose when to send it.") : new Date().toISOString()
    if (at && later && at < new Date().toISOString()) return fail("That time has already passed.")
    id = await saveCampaign(d, id || null, c, at)
    return at ? (later ? "Scheduled." : "Sending. It goes out in batches over the next few minutes.") : "Draft saved."
  })
  revalidatePath("/subscribers", "layout")
  if (r.ok && (mode === "send" || mode === "delete")) redirect("/subscribers#emails")
  if (r.ok && isNew && mode === "draft") redirect(`/subscribers/compose/${id}?saved=1`)
  return r
}
export async function previewCampaign(subject: string, preview: string, body: string): Promise<string> {
  await requireAdmin()
  // Shown inside the admin, where uploaded pictures are served from the same address.
  return renderEmail(campaignContent({ subject, preview, body_html: body }, "#", "")).html
}

/* ---- site content and settings ---- */
export const faqAction: Act = async (_, f) => {
  const id = field(f, "id"), what = field(f, "do")
  const r = await act(`question: ${what || "save"}`, text(f, "question"), async (d) => {
    if (what === "delete") { await run(d, `DELETE FROM faq WHERE id = ?1`, id); return "Deleted." }
    const q = text(f, "question", 200), a = cleanLines(f.get("answer"), 2000), sort = whole(f, "sort", "Position", 0, 999) ?? 0
    if (!q || !a) return fail("Please write a question and an answer.")
    if (id) await run(d, `UPDATE faq SET question = ?2, answer = ?3, sort = ?4, active = ?5 WHERE id = ?1`, id, q, a, sort, on(f, "active") ? 1 : 0)
    else await run(d, `INSERT INTO faq VALUES (?1, ?2, ?3, ?4, 1)`, newId("faq"), q, a, sort)
    return id ? "Saved." : "Added."
  })
  revalidatePath("/faqs")
  return r
}
export const settingsAction: Act = async (_, f) => {
  const r = await act("changed settings", "", async (d) => {
    const link = (name: string) => { const v = text(f, name, 200); return v && !(safeHref(v) ?? "").startsWith("https://") ? fail("Social links must start with https://") : v }
    const mail = (name: string) => { const v = text(f, name, 200); return v ? cleanEmail(v) ?? fail(`“${v}” isn’t an email address.`) : "" }
    await saveSettings(d, {
      priceIndividual: price(f, "individual", "the individual price"), priceCouple: price(f, "couple", "the couple price"), sessionMinutes: whole(f, "minutes", "Session length", 15, 240) ?? 60, bufferMinutes: whole(f, "buffer", "Gap between sessions", 0, 240) ?? 0,
      noticeHours: whole(f, "notice", "Notice", 0, 720) ?? 0, horizonDays: whole(f, "horizon", "Days ahead", 1, 180) ?? 42, cancellationPolicy: cleanLines(f.get("policy"), 2000), contactEmail: mail("contact"), adminNotifyEmail: mail("notify"), instagram: link("instagram"), telegram: link("telegram"),
    })
    return "Settings saved."
  })
  revalidatePath("/", "layout")
  return r
}
export const zoneAction: Act = async (_, f) => {
  const id = field(f, "id"), what = field(f, "do")
  const r = await act(`delivery area: ${what || "save"}`, text(f, "name"), async (d) => {
    if (what === "delete") { await run(d, `DELETE FROM shipping_zone WHERE id = ?1`, id); return "Deleted." }
    const name = text(f, "name", 60), first = parseGbp(f.get("first")), extra = parseGbp(field(f, "extra") || "0")
    const list = text(f, "countries", 2000).toUpperCase().split(/[\s,]+/).filter(Boolean)
    if (!name || first === null || extra === null) return fail("Please enter a name and the delivery prices.")
    const wrong = list.find((c) => c !== "*" && !isCountry(c))
    if (!list.length || wrong) return fail(wrong ? `“${wrong}” isn’t a two-letter country code.` : "Add at least one country code, or * for everywhere else.")
    if (id) await run(d, `UPDATE shipping_zone SET name = ?2, countries = ?3, first_item = ?4, extra_item = ?5, active = ?6 WHERE id = ?1`, id, name, list.join(","), first, extra, on(f, "active") ? 1 : 0)
    else await run(d, `INSERT INTO shipping_zone (id, name, countries, first_item, extra_item, sort) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`, newId("zone"), name, list.join(","), first, extra, list.includes("*") ? 99 : 1)
    return `Saved. Delivery starts at ${gbp(first)}.`
  })
  revalidatePath("/settings")
  return r
}

/* ---- reviews ---- */
export const reviewAction: Act = async (_, f) => {
  const id = field(f, "id"), what = field(f, "do")
  const r = await act(`review: ${what}`, id, async (d) => {
    if (what === "approve") { await setReviewStatus(d, id, "approved"); return "Approved. It is on the book’s page now." }
    if (what === "reject") { await setReviewStatus(d, id, "rejected"); return "Hidden from the website." }
    if (what === "delete") {
      const photo = await deleteReview(d, id)
      if (photo) await (await env()).MEDIA.delete(photo)
      return "Deleted."
    }
    return fail("Unknown action.")
  })
  revalidatePath("/reviews")
  return r
}

/* ---- promotions ---- */
export const promotionAction: Act = async (_, f) => {
  const id = field(f, "id"), what = field(f, "do")
  const r = await act(`promotion: ${what || "save"}`, id || text(f, "code", 40), async (d) => {
    if (what === "delete") { await deletePromotion(d, id); return "Deleted. Orders that used it keep their discount." }
    if (what === "pause" || what === "resume") { await run(d, `UPDATE promotion SET active = ?2 WHERE id = ?1`, id, what === "resume" ? 1 : 0); return what === "resume" ? "Resumed." : "Paused." }
    const automatic = field(f, "how") === "automatic", type = field(f, "type")
    if (type !== "percentage" && type !== "fixed" && type !== "free_shipping") return fail("Choose a kind of discount.")
    const code = text(f, "code", 40).toUpperCase()
    if (!automatic && !/^[A-Z0-9_-]{3,40}$/.test(code)) return fail("A code needs 3 to 40 letters, numbers, dashes or underscores.")
    const description = text(f, "description", 120)
    if (automatic && !description) return fail("Give the offer a name. Visitors see it at the top of the website.")
    let value = 0
    if (type === "percentage") value = whole(f, "percent", "Percent off", 1, 100) ?? fail("Enter the percentage to take off.")
    if (type === "fixed") value = price(f, "amount", "the amount off") || fail("Enter the amount to take off.")
    const day = (name: string, end: boolean) => {
      const v = text(f, name, 10)
      return /^\d{4}-\d{2}-\d{2}$/.test(v) ? zonedToUtc(v, end ? 23 * 60 + 59 : 0)?.toISOString() ?? null : null
    }
    const starts_at = day("starts", false), ends_at = day("ends", true)
    if (starts_at && ends_at && ends_at < starts_at) return fail("The end date must be after the start date.")
    const saved = await savePromotion(d, id || null, {
      code: automatic ? "" : code, description, type, value, min_subtotal: price(f, "minimum", "the minimum spend") || null,
      starts_at, ends_at, usage_limit: whole(f, "uses", "Total uses", 1, 1_000_000), active: on(f, "active"), automatic,
    })
    return saved ? (id ? "Saved." : "Added.") : fail("There is already a promotion with that code.")
  })
  revalidatePath("/promotions")
  return r
}
