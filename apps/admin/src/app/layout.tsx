import "./admin.css"
import type { Metadata, Viewport } from "next"
import Link from "next/link"
import { Nav } from "@/components/nav"
import { requireAdmin, site } from "@/lib/server"

export const dynamic = "force-dynamic"
export const viewport: Viewport = { themeColor: "#fcf8ef" }
export const metadata: Metadata = { title: { default: "Admin", template: "%s | Sunnah Consultations admin" }, icons: { icon: "/art/monogram.png" }, robots: { index: false } }
export default async function Layout({ children }: { children: React.ReactNode }) {
  const who = await requireAdmin()
  return (
    <html lang="en-GB"><body>
      <a className="skip" href="#main">Skip to content</a>
      <Nav />
      <main id="main">{children}</main>
      <footer className="foot"><nav aria-label="More"><Link href="/availability">Availability</Link><Link href="/faqs">Questions and answers</Link><Link href="/emails">Email log</Link><Link href="/settings">Settings</Link><a href={site().url} target="_blank" rel="noreferrer">View website</a></nav><p>Signed in as {who}. <a href="/cdn-cgi/access/logout">Sign out</a></p></footer>
    </body></html>
  )
}
