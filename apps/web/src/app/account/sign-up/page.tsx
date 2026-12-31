import type { Metadata } from "next"
import Link from "next/link"
import { Page } from "@/components/page"
import { SignUpForm } from "../forms"

export const metadata: Metadata = { title: "Create an account" }
export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/account" } = await searchParams
  return <Page narrow><section className="panel slim"><h1>Create your account</h1><p>It’s free. You need one to listen to lessons and recordings.</p><SignUpForm siteKey={process.env.TURNSTILE_SITE_KEY ?? ""} next={next} /><p>Already have an account? <Link href={`/account/sign-in?next=${encodeURIComponent(next)}`} className="link plain">Sign in</Link></p></section></Page>
}
