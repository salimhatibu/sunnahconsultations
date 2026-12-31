import type { Metadata } from "next"
import Link from "next/link"
import { Page } from "@/components/page"
import { SignInForm } from "../forms"

export const metadata: Metadata = { title: "Sign in" }
export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const { next = "/account", reset } = await searchParams
  return <Page narrow><section className="panel slim"><h1>Sign in</h1><p>Listen to lessons, read your books and see your orders.</p>{reset ? <p className="note good">Your password has been changed. Please sign in.</p> : null}<SignInForm siteKey={process.env.TURNSTILE_SITE_KEY ?? ""} next={next} /><p><Link href="/account/forgot" className="link plain">Forgotten your password?</Link></p><p>New here? <Link href={`/account/sign-up?next=${encodeURIComponent(next)}`} className="link plain">Create a free account</Link></p></section></Page>
}
