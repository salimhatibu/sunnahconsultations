/* eslint-disable @next/next/no-img-element */
import { Logo } from "@sc/ui"
import Link from "next/link"

export function Footer({ email, instagram, telegram }: { email: string; instagram: string; telegram: string }) {
  return (
    <footer className="foot on-dark">
      <div className="foot-in">
        <Link href="/" className="logo" style={{ color: "var(--cream)" }} aria-label="sunnahconsultations, home"><Logo light /></Link>
        <div className="foot-contact">
          <a href={`mailto:${email}`}>{email}</a>
          <span className="social">
            <a href={instagram} rel="noopener noreferrer" target="_blank" aria-label="Instagram"><img src="/art/instagram.svg" alt="" width={22} height={22} /></a>
            <a href={telegram} rel="noopener noreferrer" target="_blank" aria-label="Telegram"><img src="/art/telegram.svg" alt="" width={18} height={18} /></a>
            <span>@sunnahconsultations</span>
          </span>
        </div>
        <div className="foot-legal">
          <span><Link href="/privacy">Privacy policy</Link><Link href="/terms">Terms of use</Link></span>
          <small>© {new Date().getFullYear()} Sunnah Consultations</small>
        </div>
      </div>
    </footer>
  )
}
