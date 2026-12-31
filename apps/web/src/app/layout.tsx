import "./site.css"
import "./duroos.css"
import "./ink-keyframes.css"
import "./duroos-motion.css"
import type { Metadata, Viewport } from "next"
import { getCart, isIndexable, liveOffers } from "@sc/db"
import { Footer } from "@/components/footer"
import { Header } from "@/components/header"
import { bagId, db, settings, site } from "@/lib/server"

export const dynamic = "force-dynamic"
export const viewport: Viewport = { themeColor: "#fcf8ef" }

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(site().url),
    title: { default: "Sunnah Consultations", template: "%s | Sunnah Consultations" },
    description: "Islamic marital counselling, live classes and practical resources for every stage of your marriage.",
    icons: { icon: "/art/monogram.png" },
    robots: isIndexable(process.env) ? undefined : { index: false, follow: false },
    openGraph: { siteName: "Sunnah Consultations", type: "website", images: ["/art/hero.webp"] },
  }
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const lines = await getCart(await db(), await bagId())
  const s = await settings()
  const offer = (await liveOffers(await db()))[0]
  const until = offer?.ends_at ? ` Ends ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" }).format(new Date(offer.ends_at))}.` : ""
  return (
    <html lang="en-GB">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <Header count={lines.reduce((n, l) => n + l.quantity, 0)} offer={offer?.description ? `${offer.description.replace(/[.!]$/, "")}.${until}` : null} />
        <main id="main">{children}</main>
        <Footer email={s.contactEmail} instagram={s.instagram} telegram={s.telegram} />
      </body>
    </html>
  )
}
