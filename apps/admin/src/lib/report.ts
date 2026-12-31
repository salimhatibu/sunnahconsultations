import fontkit from "@pdf-lib/fontkit"
import type { LedgerRow } from "@sc/db"
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib"
import * as face from "./report-fonts.ts"

export type Report = { label: string; from: string; to: string; made: Date; gross: number; refunds: number; net: number; paidOut: number | null; sources: { purpose: "session" | "books" | "class"; net: number }[]; rows: LedgerRow[] }

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255)
const C = { cream: hex("#fcf8ef"), sand: hex("#f4ebdd"), paper: hex("#fffdfa"), burgundy: hex("#691e32"), plum: hex("#33131d"), navy: hex("#011c6b"), rust: hex("#8d422d"), gold: hex("#f0cca9"), ink: hex("#4d363d"), muted: hex("#77686d"), line: hex("#dfd3c5") }
const SOURCES = { session: { name: "Counselling", colour: C.burgundy }, books: { name: "Bookshop", colour: C.navy }, class: { name: "Live classes", colour: C.rust } }
const W = 595.28, H = 841.89, EDGE = 42, WIDE = W - EDGE * 2
const money = (pence: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100)
const day = (at: string | Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", ...options }).format(new Date(at))
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

/** Text is placed from the top of the page, which is how the layout below is written. */
function pen(page: PDFPage) {
  return {
    text(s: string, x: number, y: number, font: PDFFont, size: number, color: RGB = C.ink, align: "left" | "right" | "centre" = "left") {
      const known = new Set(font.getCharacterSet())
      // A character the font can't draw would leave a blank box.
      const safe = [...s].map((c) => (known.has(c.codePointAt(0) as number) ? c : "?")).join("")
      const width = font.widthOfTextAtSize(safe, size)
      page.drawText(safe, { x: x - (align === "right" ? width : align === "centre" ? width / 2 : 0), y: H - y, font, size, color })
      return width
    },
    box(x: number, y: number, width: number, height: number, color: RGB, radius = 0) {
      const r = Math.min(radius, width / 2, height / 2)
      if (!r) return page.drawRectangle({ x, y: H - y - height, width, height, color })
      page.drawSvgPath(`M ${r} 0 H ${width - r} Q ${width} 0 ${width} ${r} V ${height - r} Q ${width} ${height} ${width - r} ${height} H ${r} Q 0 ${height} 0 ${height - r} V ${r} Q 0 0 ${r} 0 Z`, { x, y: H - y, color, borderWidth: 0 })
    },
    /** A slice of a ring, from one fraction of the circle to another, clockwise from the top. */
    ring(x: number, y: number, outer: number, inner: number, from: number, to: number, color: RGB) {
      // Drawn in pieces under a half turn, so that a whole circle still works.
      for (let a = from; a < to - 1e-6; a += 0.25) {
        const b = Math.min(to, a + 0.25), at = (f: number, r: number) => `${(Math.sin(f * 2 * Math.PI) * r).toFixed(3)} ${(-Math.cos(f * 2 * Math.PI) * r).toFixed(3)}`
        page.drawSvgPath(`M ${at(a, outer)} A ${outer} ${outer} 0 0 1 ${at(b, outer)} L ${at(b, inner)} A ${inner} ${inner} 0 0 0 ${at(a, inner)} Z`, { x, y: H - y, color, borderWidth: 0 })
      }
    },
  }
}

export async function earningsPdf(r: Report): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(`Sunnah Consultations earnings, ${r.label}`); doc.setAuthor("Sunnah Consultations"); doc.setCreationDate(r.made)
  const [serif, italic, sans, bold] = await Promise.all([face.serif, face.serifItalic, face.sans, face.bold].map((f) => doc.embedFont(bytes(f))))
  const newPage = () => { const page = doc.addPage([W, H]), p = pen(page); p.box(0, 0, W, H, C.cream); return p }
  let p = newPage()

  p.box(0, 0, W, 132, C.burgundy)
  const first = p.text("sunnah", EDGE, 48, serif, 19, C.cream)
  p.text("consultations", EDGE + first, 48, italic, 19, C.cream)
  p.text("Earnings report", EDGE, 100, serif, 30, C.cream)
  p.text(r.label, W - EDGE, 100, serif, 17, C.gold, "right")

  const stats: [string, string][] = [["Gross revenue", money(r.gross)], ["Refunds", money(r.refunds)], ["Net earnings", money(r.net)], ["Paid out", r.paidOut === null ? "Not available" : money(r.paidOut)]]
  const card = (WIDE - 24) / 4
  stats.forEach(([label, value], i) => {
    const x = EDGE + i * (card + 8), strong = i === 2
    p.box(x, 152, card, 72, strong ? C.plum : C.sand, 10)
    p.text(label, x + 12, 174, sans, 9.5, strong ? C.gold : C.muted)
    p.text(value, x + 12, 205, serif, Math.min(19, (19 * (card - 24)) / serif.widthOfTextAtSize(value, 19)), strong ? C.cream : C.plum)
  })

  // Where the money came from.
  p.box(EDGE, 240, WIDE, 190, C.paper, 12)
  p.text("Earnings by source", EDGE + 18, 270, serif, 15, C.plum)
  const positive = r.sources.map((s) => Math.max(0, s.net)), total = positive.reduce((a, b) => a + b, 0)
  const cx = EDGE + 100, cy = 350
  if (total) { let at = 0; r.sources.forEach((s, i) => { const share = positive[i] / total; p.ring(cx, cy, 62, 40, at, at + share, SOURCES[s.purpose].colour); at += share }) } else p.ring(cx, cy, 62, 40, 0, 1, C.sand)
  p.text("Net", cx, cy - 6, sans, 9, C.muted, "centre")
  p.text(money(r.net), cx, cy + 12, serif, Math.min(14, (14 * 70) / serif.widthOfTextAtSize(money(r.net), 14)), C.plum, "centre")
  const left = EDGE + 200, right = EDGE + WIDE - 18
  r.sources.forEach((s, i) => {
    const y = 302 + i * 40, { name, colour } = SOURCES[s.purpose], share = total ? positive[i] / total : 0
    p.box(left, y - 8, 9, 9, colour, 2)
    p.text(name, left + 16, y, sans, 11, C.ink)
    p.text(`${money(s.net)}   ${Math.round(share * 100)}%`, right, y, bold, 11, C.plum, "right")
    p.box(left, y + 8, right - left, 7, C.sand, 3.5)
    if (share > 0) p.box(left, y + 8, Math.max(7, (right - left) * share), 7, colour, 3.5)
  })

  // Takings day by day.
  p.box(EDGE, 446, WIDE, 188, C.paper, 12)
  p.text("Takings by day", EDGE + 18, 476, serif, 15, C.plum)
  const days: string[] = []
  for (let t = new Date(r.from).getTime() + 12 * 3600_000; t < new Date(r.to).getTime(); t += 86_400_000) days.push(day(new Date(t), { day: "numeric" }))
  const byDay = days.map((d) => r.rows.filter((x) => x.kind === "Payment" && day(x.at, { day: "numeric" }) === d).reduce((n, x) => n + x.amount, 0))
  const top = Math.max(...byDay, 0), base = 604, tall = 92, slot = (WIDE - 36) / days.length
  if (top) p.text(`Best day ${money(top)}`, right, 476, sans, 9.5, C.muted, "right")
  p.box(EDGE + 18, base, WIDE - 36, 0.8, C.line)
  byDay.forEach((v, i) => {
    const x = EDGE + 18 + i * slot
    if (v > 0) p.box(x + 1.5, base - Math.max(3, (v / top) * tall), slot - 3, Math.max(3, (v / top) * tall), C.burgundy, 2)
    if (i === 0 || (i + 1) % 5 === 0) p.text(days[i], x + slot / 2, base + 16, sans, 8.5, C.muted, "centre")
  })
  if (!top) p.text("No payments this month.", W / 2, 560, sans, 10.5, C.muted, "centre")

  const payments = r.rows.filter((x) => x.kind === "Payment"), customers = new Set(payments.map((x) => x.email.toLowerCase())).size
  const facts: [string, string][] = [[String(payments.length), payments.length === 1 ? "payment" : "payments"], [money(payments.length ? Math.round(r.gross / payments.length) : 0), "average payment"], [String(customers), customers === 1 ? "paying customer" : "paying customers"], [String(r.rows.length - payments.length), r.rows.length - payments.length === 1 ? "refund" : "refunds"]]
  facts.forEach(([value, label], i) => {
    const x = EDGE + (WIDE / 4) * (i + 0.5)
    p.text(value, x, 672, serif, 20, C.burgundy, "centre")
    p.text(label, x, 690, sans, 9.5, C.muted, "centre")
  })
  p.text("Figures are before Stripe’s fees, which Stripe takes from each payout.", EDGE, 726, sans, 9, C.muted)

  if (r.rows.length) {
    const columns = () => { const y = 92; p.text("Transactions", EDGE, 56, serif, 20, C.plum); p.text(r.label, W - EDGE, 56, sans, 10, C.muted, "right"); p.box(EDGE, 74, WIDE, 26, C.burgundy, 6); for (const [t, x, align] of [["Date", 12, "left"], ["Name", 78, "left"], ["Source", 290, "left"], ["Type", 376, "left"], ["Amount", WIDE - 12, "right"]] as const) p.text(t, EDGE + x, y - 1, bold, 9.5, C.cream, align); return 122 }
    const fit = (s: string, width: number) => { let t = s; while (t.length > 1 && sans.widthOfTextAtSize(t, 10) > width) t = `${t.slice(0, -2)}…`; return t }
    const known = new Set(sans.getCharacterSet())
    // Accents the font lacks are dropped. A name it can't write at all gives way to the email address.
    const printable = (name: string, email: string) => {
      const plain = [...name].map((c) => (known.has(c.codePointAt(0) as number) ? c : c.normalize("NFD").replace(/\p{M}/gu, "").replace(/[ʿʾ]/g, "'"))).join("")
      return plain && [...plain].every((c) => known.has(c.codePointAt(0) as number)) ? plain : email
    }
    let y = 0
    r.rows.forEach((row, i) => {
      if (!y || y > 776) { p = newPage(); y = columns() }
      if (i % 2) p.box(EDGE, y - 15, WIDE, 24, C.sand, 4)
      p.text(day(row.at, { day: "numeric", month: "short" }), EDGE + 12, y, sans, 10)
      p.text(fit(printable(row.name, row.email), 200), EDGE + 78, y, sans, 10)
      p.text(SOURCES[row.purpose as keyof typeof SOURCES]?.name ?? row.purpose, EDGE + 290, y, sans, 10)
      p.text(row.kind, EDGE + 376, y, sans, 10, row.kind === "Refund" ? C.rust : C.ink)
      p.text(money(row.amount), EDGE + WIDE - 12, y, bold, 10, row.amount < 0 ? C.rust : C.plum, "right")
      y += 24
    })
  }

  const pages = doc.getPages()
  pages.forEach((page, i) => {
    const q = pen(page)
    q.box(EDGE, 800, WIDE, 0.8, C.line)
    q.text(`Made ${day(r.made, { day: "numeric", month: "long", year: "numeric" })}. Private: contains customer names.`, EDGE, 818, sans, 8.5, C.muted)
    q.text(`Page ${i + 1} of ${pages.length}`, W - EDGE, 818, sans, 8.5, C.muted, "right")
  })
  return doc.save()
}
