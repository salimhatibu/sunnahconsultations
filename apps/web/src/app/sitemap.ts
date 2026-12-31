import { allLessons, listBooks, listSeries, upcomingClasses } from "@sc/db"
import type { MetadataRoute } from "next"
import { listRecordings } from "@/lib/content"
import { db, site } from "@/lib/server"

export const dynamic = "force-dynamic"
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const d = await db()
  const [books, classes, recordings, lessons, series] = await Promise.all([listBooks(d), upcomingClasses(d), listRecordings(d), allLessons(d), listSeries(d)])
  return ["", "/about", "/counselling", "/classes", "/recordings", "/duroos", "/books", "/privacy", "/terms", ...books.map((b) => `/books/${b.slug}`), ...classes.map((c) => `/classes/${c.slug}`), ...recordings.map((r) => `/recordings/${r.slug}`), ...series.map((s) => `/duroos/series/${s.slug}`), ...lessons.map((r) => `/duroos/${r.slug}`)].map((p) => ({ url: site().url + p }))
}
