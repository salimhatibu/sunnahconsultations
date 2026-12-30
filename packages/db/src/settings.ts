import { all, iso, type D1 } from "./client.ts"

export type Settings = {
  /** Pence. Null until a price is set, and booking stays closed until then. */
  priceIndividual: number | null
  priceCouple: number | null
  sessionMinutes: number
  bufferMinutes: number
  noticeHours: number
  horizonDays: number
  cancellationPolicy: string
  contactEmail: string
  adminNotifyEmail: string
  instagram: string
  telegram: string
}

export const DEFAULTS: Settings = {
  priceIndividual: null, priceCouple: null, sessionMinutes: 60, bufferMinutes: 15, noticeHours: 24, horizonDays: 42,
  cancellationPolicy: "", contactEmail: "sunnahconsultations@outlook.com", adminNotifyEmail: "",
  instagram: "https://www.instagram.com/sunnahconsultations", telegram: "https://t.me/sunnahconsultations",
}

export async function getSettings(db: D1): Promise<Settings> {
  const out: Record<string, unknown> = { ...DEFAULTS }
  for (const row of await all<{ key: string; value: string }>(db, `SELECT key, value FROM setting`)) {
    if (row.key in DEFAULTS) out[row.key] = JSON.parse(row.value)
  }
  return out as Settings
}

export async function saveSettings(db: D1, values: Partial<Settings>): Promise<void> {
  const entries = Object.entries(values).filter(([key]) => key in DEFAULTS)
  if (!entries.length) return
  await db.batch(entries.map(([key, value]) =>
    db.prepare(`INSERT INTO setting (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = ?3`).bind(key, JSON.stringify(value), iso())))
}
