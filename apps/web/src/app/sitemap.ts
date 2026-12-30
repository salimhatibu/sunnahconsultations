import { listBooks, upcomingClasses } from "@sc/db"
import type { MetadataRoute } from "next"
import { listRecordings } from "@/lib/content"
import { db, site } from "@/lib/server"

export const dynamic = "force-dynamic"
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const d = await db()
  const [books, classes, recordings] = await Promise.all([listBooks(d), upcomingClasses(d), listRecordings(d)])
  return ["", "/about", "/counselling", "/classes", "/recordings", "/books", "/privacy", "/terms", ...books.map((b) => `/books/${b.slug}`), ...classes.map((c) => `/classes/${c.slug}`), ...recordings.map((r) => `/recordings/${r.slug}`)].map((p) => ({ url: site().url + p }))
}
