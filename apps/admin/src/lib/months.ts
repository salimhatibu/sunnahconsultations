import { monthStart } from "@sc/shared"
const label = (d: Date) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" }).format(d)
/** The last 12 months, newest first, each with its start and end. */
export function months(now = new Date()) {
  return Array.from({ length: 12 }, (_, i) => {
    const from = monthStart(now, undefined, i)
    return { key: new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "Europe/London" }).format(from), label: label(from), from: from.toISOString(), to: monthStart(now, undefined, i - 1).toISOString() }
  })
}
export const pickMonth = (key?: string) => { const all = months(); return all.find((m) => m.key === key) ?? all[0] }
