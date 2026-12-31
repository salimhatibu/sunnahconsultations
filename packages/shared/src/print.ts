// Works out which Lulu book to order from the print file itself, so nobody has to type a product code.
import { LULU_BOOKS } from "./lulu-packages.ts"

const NAMES: Record<string, string> = {
  "0425X0687": "4.25 × 6.875 in (pocket)", "0500X0800": "5 × 8 in", "0550X0850": "5.5 × 8.5 in", "0583X0827": "A5", "0600X0900": "6 × 9 in", "0614X0921": "6.14 × 9.21 in (royal)", "0663X1025": "6.63 × 10.25 in",
  "0700X1000": "7 × 10 in", "0744X0968": "7.44 × 9.68 in", "0750X0750": "7.5 × 7.5 in", "0827X1169": "A4", "0850X0850": "8.5 × 8.5 in", "0850X1100": "8.5 × 11 in", "0900X0700": "9 × 7 in", "1100X0850": "11 × 8.5 in", "1169X0827": "A4 landscape",
}
export const bookSize = (trim: string) => NAMES[trim] ?? trim

/** The book size a page belongs to. A file may be exactly that size, or carry 0.125 in of bleed on every side. */
export function trimOf(width: number, height: number): string | null {
  const near = (bleed: number) => Object.keys(NAMES).find((t) => { const [w, h] = t.split("X").map((n) => (Number(n) / 100 + bleed) * 72); return Math.abs(w - width) <= 3 && Math.abs(h - height) <= 3 })
  return near(0) ?? near(0.25) ?? null
}

export type PrintOptions = { color: string; binding: string; paper: string; finish: string }
export const PRINT_DEFAULTS: PrintOptions = { color: "BW", binding: "PB", paper: "060UW444", finish: "M" }
/** The choices a product code was made from, so an existing book keeps them. */
export function optionsOf(code: string | null): PrintOptions {
  const p = code?.split(".")
  return p?.length === 6 ? { color: p[1], binding: p[3] === "CW" ? "CW" : "PB", paper: p[4] === "060UC444" ? "060UC444" : "060UW444", finish: p[5][0] === "G" ? "G" : "M" } : PRINT_DEFAULTS
}

export function luluPackage(trim: string, o: PrintOptions, pages: number): { code: string } | { error: string } {
  const color = o.color === "FC" ? "FC" : "BW", paper = color === "FC" ? "080CW444" : o.paper === "060UC444" ? "060UC444" : "060UW444"
  // A paperback needs 32 pages for a spine. A thinner one is stapled.
  const binding = o.binding === "CW" ? "CW" : pages < 32 ? "SS" : "PB"
  const key = `${trim}.${color}.STD.${binding}.${paper}`, range = LULU_BOOKS[key]
  if (!range) return { error: `Lulu doesn’t print a ${binding === "CW" ? "hardcover" : "book like this"} at ${bookSize(trim)}. Try other print options.` }
  if (pages < range[0] || pages > range[1]) return { error: `This kind of book needs ${range[0]} to ${range[1]} pages. The file has ${pages}.` }
  return { code: `${key}.${o.finish === "G" ? "G" : "M"}XX` }
}
