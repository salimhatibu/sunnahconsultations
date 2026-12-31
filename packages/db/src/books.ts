import { isCountry, newId } from "@sc/shared"
import { all, iso, one, run, type D1 } from "./client.ts"

export type Format = "digital" | "print"
export type Book = {
  id: string; slug: string; title: string; summary: string; description: string; pages: number | null; status: "draft" | "published"; is_sample: number
  cover_key: string | null; cover_colour: string; panel_colour: string; cover_art: string | null
  digital_enabled: number; digital_price: number | null; pdf_key: string | null
  print_enabled: number; print_price: number | null; print_supply: "stock" | "lulu"; stock: number
  lulu_package_id: string | null; lulu_cover_key: string | null; lulu_interior_key: string | null; sort: number; created_at: string; updated_at: string
}

export const listBooks = (db: D1) => all<Book>(db, `SELECT * FROM book WHERE status = 'published' ORDER BY sort, created_at`)
export const bookBySlug = (db: D1, slug: string) => one<Book>(db, `SELECT * FROM book WHERE slug = ?1 AND status = 'published'`, slug)

/** Price of a format, or null when it cannot be bought right now. */
export function priceOf(book: Book, format: Format): number | null {
  if (book.status !== "published") return null
  if (format === "digital") return book.digital_enabled && book.pdf_key ? book.digital_price : null
  if (!book.print_enabled || book.print_price === null) return null
  if (book.print_supply === "stock") return book.stock > 0 ? book.print_price : null
  return book.lulu_package_id && book.lulu_cover_key && book.lulu_interior_key ? book.print_price : null
}

export type CartLine = { book: Book; format: Format; quantity: number; unit: number; total: number; available: boolean }

export async function getCart(db: D1, cartId: string | undefined): Promise<CartLine[]> {
  if (!cartId) return []
  const rows = await all<Book & { c_format: Format; c_quantity: number }>(db,
    `SELECT b.*, i.format AS c_format, i.quantity AS c_quantity FROM cart_item i JOIN book b ON b.id = i.book_id WHERE i.cart_id = ?1 ORDER BY b.sort, b.id, i.format`, cartId)
  return rows.map(({ c_format, c_quantity, ...book }) => {
    const unit = priceOf(book, c_format)
    const enough = c_format === "digital" || book.print_supply === "lulu" || book.stock >= c_quantity
    return { book, format: c_format, quantity: c_quantity, unit: unit ?? 0, total: (unit ?? 0) * c_quantity, available: unit !== null && enough }
  })
}

/** Adds to the bag, or sets a printed quantity. Reading online is one per person. Returns the bag id. */
export async function setCartItem(db: D1, cartId: string | undefined, bookId: string, format: Format, quantity: number, mode: "add" | "set"): Promise<string> {
  const known = cartId ? await one(db, `SELECT id FROM cart WHERE id = ?1`, cartId) : null
  const id = known ? (cartId as string) : newId("cart")
  if (!known) await run(db, `INSERT INTO cart (id, created_at, updated_at) VALUES (?1, ?2, ?2)`, id, iso())
  const n = Math.min(20, Math.max(0, Math.trunc(quantity)))
  if (n === 0) await run(db, `DELETE FROM cart_item WHERE cart_id = ?1 AND book_id = ?2 AND format = ?3`, id, bookId, format)
  else await run(db, `INSERT INTO cart_item (cart_id, book_id, format, quantity) VALUES (?1,?2,?3,?4)
      ON CONFLICT(cart_id, book_id, format) DO UPDATE SET quantity = CASE WHEN ?3 = 'digital' THEN 1 WHEN ?5 = 'add' THEN MIN(20, quantity + ?4) ELSE ?4 END`,
    id, bookId, format, format === "digital" ? 1 : n, mode)
  await run(db, `UPDATE cart SET updated_at = ?2 WHERE id = ?1`, id, iso())
  return id
}

export type Address = { name: string; line1: string; line2: string; city: string; region: string; postcode: string; country: string; phone: string }
export type Zone = { id: string; name: string; countries: string; first_item: number; extra_item: number; active: number; sort: number }
export const listZones = (db: D1) => all<Zone>(db, `SELECT * FROM shipping_zone ORDER BY sort`)

/** Delivery cost for the printed copies in a bag. "*" in a zone means everywhere not listed elsewhere. */
export function shippingFor(zones: Zone[], country: string, printCount: number): number | null {
  if (printCount === 0) return 0
  if (!isCountry(country)) return null
  const live = zones.filter((z) => z.active)
  const zone = live.find((z) => z.countries.split(",").includes(country)) ?? live.find((z) => z.countries === "*")
  return zone ? zone.first_item + zone.extra_item * (printCount - 1) : null
}

/* ------------------------------------------------------------ reading */

/** Offered online for nothing, so anyone signed in may read it. */
const FREE = `(b.status = 'published' AND b.digital_enabled = 1 AND b.digital_price = 0)`
/** Bought, or given by a discount that took the whole price off. */
const HELD = `b.id IN (SELECT i.book_id FROM order_item i JOIN customer_order o ON o.id = i.order_id
       WHERE i.format = 'digital' AND i.revoked_at IS NULL AND o.customer_id = ?1 AND o.status <> 'refunded'
     UNION SELECT g.book_id FROM book_grant g WHERE g.customer_id = ?1)`

/** The reader's copy, or null. Checked on every request for a book. */
export const ownedBook = (db: D1, customerId: string, slug: string) =>
  one<Book>(db, `SELECT b.* FROM book b WHERE b.slug = ?2 AND b.pdf_key IS NOT NULL AND (${FREE} OR ${HELD})`, customerId, slug)

export type LibraryBook = Book & { page: number | null; percent: number | null; read_at: string | null }
/** Books that are theirs, and free books they have opened. */
export const libraryFor = (db: D1, customerId: string) =>
  all<LibraryBook>(db, `SELECT b.*, r.page, r.percent, r.updated_at AS read_at FROM book b LEFT JOIN reading_progress r ON r.book_id = b.id AND r.customer_id = ?1
     WHERE ${HELD} OR (${FREE} AND r.book_id IS NOT NULL) ORDER BY r.updated_at DESC, b.sort`, customerId)

export const getProgress = (db: D1, customerId: string, bookId: string) =>
  one<{ page: number; percent: number; bookmarks: string }>(db, `SELECT page, percent, bookmarks FROM reading_progress WHERE customer_id = ?1 AND book_id = ?2`, customerId, bookId)
export const saveProgress = (db: D1, customerId: string, bookId: string, p: { page: number; percent: number; bookmarks: number[] }) =>
  run(db, `INSERT INTO reading_progress (customer_id, book_id, page, percent, bookmarks, updated_at) VALUES (?1,?2,?3,?4,?5,?6)
     ON CONFLICT(customer_id, book_id) DO UPDATE SET page = ?3, percent = ?4, bookmarks = ?5, updated_at = ?6`, customerId, bookId, p.page, p.percent, JSON.stringify(p.bookmarks), iso())
