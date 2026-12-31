import { newId } from "@sc/shared"
import { all, iso, isUniqueError, one, run, type D1 } from "./client.ts"

export type PromotionType = "percentage" | "fixed" | "free_shipping"
export type Promotion = {
  id: string; code: string; description: string; type: PromotionType; value: number; min_subtotal: number | null; starts_at: string | null; ends_at: string | null
  usage_limit: number | null; used_count: number; active: number; automatic: number; created_at: string
}
export type Offer = { code: string; automatic: boolean; description: string; discount: number; freeShipping: boolean }

const LIVE = `active = 1 AND (starts_at IS NULL OR starts_at <= ?1) AND (ends_at IS NULL OR ends_at >= ?1) AND (usage_limit IS NULL OR used_count < usage_limit)`
/** Stripe can't take less than this. */
const SMALLEST = 30

export const livePromotion = (db: D1, code: string) => one<Promotion>(db, `SELECT * FROM promotion WHERE code = ?2 AND automatic = 0 AND ${LIVE}`, iso(), code)
/** Offers that apply by themselves, which the website can announce. */
export const liveOffers = (db: D1) => all<Promotion>(db, `SELECT * FROM promotion WHERE automatic = 1 AND ${LIVE} ORDER BY created_at DESC`, iso())

/** What one promotion does to a bag, or null when the bag doesn't qualify. Delivery is null until a country is chosen. */
function apply(p: Promotion, subtotal: number, shipping: number | null): Offer | null {
  if (p.min_subtotal && subtotal < p.min_subtotal) return null
  const freeShipping = p.type === "free_shipping"
  let discount = p.type === "percentage" ? Math.round((subtotal * p.value) / 100) : p.type === "fixed" ? Math.min(p.value, subtotal) : 0
  const left = subtotal - discount + (freeShipping ? 0 : shipping ?? 0)
  if (discount && left > 0 && left < SMALLEST) discount = Math.max(0, discount - (SMALLEST - left))
  if (!discount && !(freeShipping && shipping !== 0)) return null
  return { code: p.code, automatic: Boolean(p.automatic), description: p.description, discount, freeShipping }
}

/** The code the buyer entered if it helps, otherwise the most generous automatic offer. */
export async function offerFor(db: D1, code: string | null, subtotal: number, shipping: number | null): Promise<Offer | null> {
  if (subtotal <= 0) return null
  const entered = code ? await livePromotion(db, code) : null
  const chosen = entered ? apply(entered, subtotal, shipping) : null
  if (chosen) return chosen
  const worth = (o: Offer) => o.discount + (o.freeShipping ? shipping ?? 0 : 0)
  return (await liveOffers(db)).map((p) => apply(p, subtotal, shipping)).filter((o): o is Offer => o !== null).sort((a, b) => worth(b) - worth(a))[0] ?? null
}

/** Puts a code on a bag, or takes it off with null. */
export const setBagCode = (db: D1, cartId: string, code: string | null) => run(db, `UPDATE cart SET promotion_code = ?2, updated_at = ?3 WHERE id = ?1`, cartId, code, iso())
export const bagCode = async (db: D1, cartId: string) => (await one<{ code: string | null }>(db, `SELECT promotion_code AS code FROM cart WHERE id = ?1`, cartId))?.code ?? null

export const listPromotions = (db: D1) => all<Promotion>(db, `SELECT * FROM promotion ORDER BY created_at DESC`)
export type PromotionInput = Pick<Promotion, "code" | "description" | "type" | "value" | "min_subtotal" | "starts_at" | "ends_at" | "usage_limit"> & { active: boolean; automatic: boolean }
/** False when another promotion already has that code. */
export async function savePromotion(db: D1, id: string | null, p: PromotionInput): Promise<boolean> {
  const code = p.code || `AUTO-${newId("p").slice(-8).toUpperCase()}`
  const values = [code, p.description, p.type, p.value, p.min_subtotal, p.starts_at, p.ends_at, p.usage_limit, p.active ? 1 : 0, p.automatic ? 1 : 0]
  try {
    if (id) await run(db, `UPDATE promotion SET code = ?2, description = ?3, type = ?4, value = ?5, min_subtotal = ?6, starts_at = ?7, ends_at = ?8, usage_limit = ?9, active = ?10, automatic = ?11 WHERE id = ?1`, id, ...values)
    else await run(db, `INSERT INTO promotion (code, description, type, value, min_subtotal, starts_at, ends_at, usage_limit, active, automatic, id, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`, ...values, newId("promo"), iso())
  } catch (error) {
    if (isUniqueError(error)) return false
    throw error
  }
  return true
}
export const deletePromotion = (db: D1, id: string) => run(db, `DELETE FROM promotion WHERE id = ?1`, id)
