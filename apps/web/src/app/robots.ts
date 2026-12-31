import { isIndexable } from "@sc/db"
import type { MetadataRoute } from "next"
import { site } from "@/lib/server"

export const dynamic = "force-dynamic"
export default function robots(): MetadataRoute.Robots {
  if (!isIndexable(process.env)) return { rules: { userAgent: "*", disallow: "/" } }
  return { rules: { userAgent: "*", allow: "/", disallow: ["/account", "/bag", "/checkout", "/read/", "/live/", "/call/", "/api/", "/updates/"] }, sitemap: `${site().url}/sitemap.xml` }
}
