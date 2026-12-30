import { callOpen, getBooking } from "@sc/db"
import { notFound } from "next/navigation"
import { Head } from "@/components/ui"
import { db } from "@/lib/server"
import { CoachCall } from "./room"

export const metadata = { title: "Private call" }
export default async function Call({ params }: { params: Promise<{ id: string }> }) {
  const b = await getBooking(await db(), (await params).id)
  if (!b || !callOpen(b)) notFound()
  return <><Head title={`Call with ${b.name}`} sub="Private. This call isn’t recorded." /><div className="work"><CoachCall id={b.id} client={b.name} /></div></>
}
