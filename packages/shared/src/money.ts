/** £12 for whole pounds when `short`, otherwise £12.00. */
export function gbp(pence: number, short = false): string {
  const whole = short && pence % 100 === 0
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(pence / 100)
}

/** Reads a typed price such as "£1,250.50" into pence. Null when it is not a price. */
export function parseGbp(value: unknown): number | null {
  const text = String(value ?? "").replace(/[£,\s]/g, "")
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(text)) return null
  const [pounds, pence = ""] = text.split(".")
  return Number(pounds) * 100 + Number(pence.padEnd(2, "0"))
}
