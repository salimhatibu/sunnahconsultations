import { getBook } from "@sc/db"
import { notFound } from "next/navigation"
import { db } from "@/lib/server"
import { BookForm } from "../form"
export const metadata = { title: "Edit book" }
export default async function EditBook({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const b = await getBook(await db(), (await params).id)
  if (!b) notFound()
  return <BookForm b={b} saved={Boolean((await searchParams).saved)} />
}
