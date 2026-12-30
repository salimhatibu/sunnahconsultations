"use server"
import { one, setCartItem, type Format } from "@sc/db"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { bagId, db, setBag, type FormState } from "@/lib/server"

const read = (form: FormData) => ({ book: String(form.get("book") ?? ""), format: (form.get("format") === "print" ? "print" : "digital") as Format })

export async function addToBag(_: FormState, form: FormData): Promise<FormState> {
  const { book, format } = read(form)
  const d = await db()
  if (!(await one(d, `SELECT 1 AS x FROM book WHERE id = ?1 AND status = 'published'`, book))) return { error: "That book isn’t on sale." }
  await setBag(await setCartItem(d, await bagId(), book, format, 1, "add"))
  redirect("/bag")
}
export async function changeBag(form: FormData) {
  const { book, format } = read(form)
  const bag = await bagId()
  if (bag) await setCartItem(await db(), bag, book, format, Number(form.get("quantity")) || 0, "set")
  revalidatePath("/", "layout")
}
