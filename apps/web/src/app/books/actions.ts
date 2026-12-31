"use server"
import { addReview, bookBySlug } from "@sc/db"
import { cleanLines, cleanText } from "@sc/shared"
import { revalidatePath } from "next/cache"
import { db, env, getCustomer, throttled, TOO_MANY, type FormState } from "@/lib/server"

/** What a picture really is, from its first bytes. */
function kindOf(b: Uint8Array): "jpeg" | "png" | "webp" | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg"
  if (b[0] === 0x89 && text(1, 4) === "PNG") return "png"
  return text(0, 4) === "RIFF" && text(8, 12) === "WEBP" ? "webp" : null
}

export async function submitReview(_: FormState, form: FormData): Promise<FormState> {
  const me = await getCustomer()
  if (!me) return { error: "Please sign in to write a review." }
  const slug = String(form.get("slug") ?? ""), rating = Number(form.get("rating")), body = cleanLines(form.get("body"), 4000)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose a star rating." }
  if (body.length < 10) return { error: "Please write at least a sentence." }
  if (await throttled("review", 20, 3600, { value: me.id, limit: 10 })) return { error: TOO_MANY }
  const d = await db(), book = await bookBySlug(d, slug)
  if (!book) return { error: "That book isn’t on sale." }
  const photo = form.get("photo")
  let key: string | null = null
  const bucket = (await env()).MEDIA
  if (photo instanceof File && photo.size) {
    if (photo.size > 900_000) return { error: "Please choose a smaller photo." }
    const bytes = new Uint8Array(await photo.arrayBuffer()), kind = kindOf(bytes)
    if (!kind) return { error: "Please use a JPG, PNG or WebP photo." }
    key = `reviews/${crypto.randomUUID()}`
    await bucket.put(key, bytes, { httpMetadata: { contentType: `image/${kind}` } })
  }
  if (!(await addReview(d, { book_id: book.id, customer_id: me.id, author_name: me.name, rating, title: cleanText(form.get("title"), 120), body, photo_key: key }))) {
    if (key) await bucket.delete(key)
    return { error: "You have already reviewed this book. Thank you." }
  }
  revalidatePath(`/books/${slug}`)
  return { ok: true, message: "Thank you. Your review will appear once it has been approved." }
}
