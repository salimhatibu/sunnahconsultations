import { newId } from "@sc/shared"
import { all, iso, isUniqueError, one, run, type D1 } from "./client.ts"

export type Review = { id: string; book_id: string; customer_id: string; author_name: string; rating: number; title: string; body: string; photo_key: string | null; status: "pending" | "approved" | "rejected"; created_at: string }

/** Approved reviews of a book, newest first. A review is verified when its writer bought the book. */
export const reviewsFor = (db: D1, bookId: string) => all<Review & { verified: number }>(db,
  `SELECT r.*, EXISTS (SELECT 1 FROM order_item i JOIN customer_order o ON o.id = i.order_id WHERE i.book_id = r.book_id AND o.customer_id = r.customer_id AND o.status <> 'refunded') AS verified
     FROM review r WHERE r.book_id = ?1 AND r.status = 'approved' ORDER BY r.created_at DESC LIMIT 100`, bookId)
export type Rating = { book_id: string; average: number; count: number }
export const ratings = async (db: D1) => new Map((await all<Rating>(db, `SELECT book_id, AVG(rating) AS average, COUNT(*) AS count FROM review WHERE status = 'approved' GROUP BY book_id`)).map((r) => [r.book_id, r]))
export const myReview = (db: D1, bookId: string, customerId: string) => one<Review>(db, `SELECT * FROM review WHERE book_id = ?1 AND customer_id = ?2 AND status <> 'rejected'`, bookId, customerId)

/** Held until approved. False when this person has already reviewed the book. */
export async function addReview(db: D1, r: Pick<Review, "book_id" | "customer_id" | "author_name" | "rating" | "title" | "body" | "photo_key">): Promise<boolean> {
  try {
    await run(db, `INSERT INTO review (id, book_id, customer_id, author_name, rating, title, body, photo_key, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)`,
      newId("rev"), r.book_id, r.customer_id, r.author_name, r.rating, r.title, r.body, r.photo_key, iso())
  } catch (error) {
    if (isUniqueError(error)) return false
    throw error
  }
  return true
}
export const listAllReviews = (db: D1) => all<Review & { book_title: string; email: string }>(db,
  `SELECT r.*, b.title AS book_title, c.email FROM review r JOIN book b ON b.id = r.book_id JOIN customer c ON c.id = r.customer_id ORDER BY r.status <> 'pending', r.created_at DESC LIMIT 200`)
export const pendingReviews = async (db: D1) => (await one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM review WHERE status = 'pending'`))?.n ?? 0
export const setReviewStatus = (db: D1, id: string, status: Review["status"]) => run(db, `UPDATE OR IGNORE review SET status = ?2 WHERE id = ?1`, id, status)
/** Returns the photo that should be deleted with it. */
export async function deleteReview(db: D1, id: string): Promise<string | null> {
  const r = await one<{ photo_key: string | null }>(db, `SELECT photo_key FROM review WHERE id = ?1`, id)
  await run(db, `DELETE FROM review WHERE id = ?1`, id)
  return r?.photo_key ?? null
}
