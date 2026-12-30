import type { Metadata } from "next"
import { Page } from "@/components/page"
import { ForgotForm } from "../forms"

export const metadata: Metadata = { title: "Reset your password" }
export default function Forgot() {
  return <Page narrow back={["/account/sign-in", "Back to sign in"]}><section className="panel slim"><h1>Reset your password</h1><p>We’ll email you a link to choose a new one.</p><ForgotForm siteKey={process.env.TURNSTILE_SITE_KEY ?? ""} /></section></Page>
}
