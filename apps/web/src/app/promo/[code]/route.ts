import { livePromotion, setBagCode, setCartItem } from "@sc/db"
import { redirect } from "next/navigation"
import { bagId, db, setBag, throttled } from "@/lib/server"

/** A link to share: /promo/CODE puts the code on the visitor's bag, ready for when they buy. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.slice(0, 40)
  if (await throttled("promo", 20, 900)) return redirect("/books")
  const d = await db(), found = await livePromotion(d, code)
  if (!found) return redirect("/bag?promo=invalid")
  // A quantity of nothing makes a bag without putting anything in it.
  const bag = await setCartItem(d, await bagId(), "", "digital", 0, "set")
  await setBag(bag)
  await setBagCode(d, bag, found.code)
  return redirect("/books")
}
