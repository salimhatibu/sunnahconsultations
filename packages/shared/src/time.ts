/** Abu Ibrahim's calendar runs on UK time, which is GMT in winter and BST in summer. */
export const SITE_ZONE = "Europe/London"

const parts = (date: Date, zone: string) => {
  const out: Record<string, string> = {}
  for (const p of new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date)) out[p.type] = p.value
  return out
}

/** Milliseconds the zone is ahead of UTC at that instant. */
function offset(date: Date, zone: string): number {
  const p = parts(date, zone)
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(date.getTime() / 1000) * 1000
}

/**
 * The instant a wall-clock time happens in a zone. Null when the clock skips
 * that time (01:30 on the night summer time starts).
 */
export function zonedToUtc(day: string, minutes: number, zone = SITE_ZONE): Date | null {
  const [y, m, d] = day.split("-").map(Number)
  const wall = Date.UTC(y, m - 1, d, 0, minutes)
  let at = new Date(wall - offset(new Date(wall), zone))
  at = new Date(wall - offset(at, zone))
  return localDay(at, zone) === day && localMinutes(at, zone) === minutes ? at : null
}

/** YYYY-MM-DD in the zone. */
export function localDay(date: Date, zone = SITE_ZONE): string {
  const p = parts(date, zone)
  return `${p.year}-${p.month}-${p.day}`
}

export function localMinutes(date: Date, zone = SITE_ZONE): number {
  const p = parts(date, zone)
  return +p.hour * 60 + +p.minute
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** The start of the current month in the zone, as an instant. */
export function monthStart(now = new Date(), zone = SITE_ZONE, back = 0): Date {
  const [y, m] = localDay(now, zone).split("-").map(Number)
  const first = new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 10)
  return zonedToUtc(first, 0, zone) as Date
}

export function isZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone || zone.length > 60) return false
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone })
    return true
  } catch {
    return false
  }
}

const fmt = (date: Date | string, zone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...options }).format(new Date(date)).replace(/[\u202f\u00a0]/g, " ")

/** GMT, BST, EAT… whichever applies on that day. */
export function zoneName(date: Date | string, zone = SITE_ZONE): string {
  const name = new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "short" }).formatToParts(new Date(date)).find((p) => p.type === "timeZoneName")
  return name?.value ?? zone
}

/** 11 Jan 2027 */
export const shortDate = (d: Date | string, zone = SITE_ZONE) => fmt(d, zone, { day: "numeric", month: "short", year: "numeric" })
/** Monday, 11 January 2027 */
export const longDate = (d: Date | string, zone = SITE_ZONE) => fmt(d, zone, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
/** 19:00 */
export const clock = (d: Date | string, zone = SITE_ZONE) => fmt(d, zone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
/** 6:00 pm */
export const clock12 = (d: Date | string, zone = SITE_ZONE) => fmt(d, zone, { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase()
/** Monday, 11 January 2027 at 19:00 GMT */
export const whenText = (d: Date | string, zone = SITE_ZONE) => `${longDate(d, zone)} at ${clock(d, zone)} ${zoneName(d, zone)}`

/** 1:02:03 or 04:20 */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const two = (n: number) => String(n).padStart(2, "0")
  const h = Math.floor(s / 3600)
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`
}

/** Reads "04:20" or "1:02:03" into seconds. */
export function parseDuration(value: string): number | null {
  const m = /^(?:(\d{1,2}):)?([0-9]{1,3}):([0-5]\d)$/.exec(value.trim())
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null
}
