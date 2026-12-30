import { audienceStats } from "@sc/db"
import { db, emailLive } from "@/lib/server"
import { Compose } from "./form"
export const metadata = { title: "Compose email" }
export default async function ComposePage() { return <Compose active={(await audienceStats(await db(), "")).active} live={emailLive()} /> }
