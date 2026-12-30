import type { Metadata } from "next"
import { Page } from "@/components/page"
import { ResetForm } from "../forms"

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" }
export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <Page narrow><section className="panel slim"><h1>Choose a new password</h1><ResetForm token={(await searchParams).token ?? ""} /></section></Page>
}
