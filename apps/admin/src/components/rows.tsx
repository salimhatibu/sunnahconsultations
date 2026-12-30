import type { OrderRow } from "@sc/db"
import { gbp, shortDate } from "@sc/shared"
import { Go, Pill } from "./ui"

export const ORDER_HEAD = ["Order", "Customer", "Book", "Date", "Total", "Payment", "Delivery", "Actions"]
const DELIVERY: Record<string, [string, string]> = { none: ["paid", "Delivered"], unfulfilled: ["pending", "To send"], printing: ["pending", "Printing"], shipped: ["paid", "Sent"], delivered: ["paid", "Delivered"], cancelled: ["pending", "Cancelled"] }
export function Delivery({ o }: { o: Pick<OrderRow, "status" | "fulfilment"> }) {
  const [state, label] = o.status === "refunded" && o.fulfilment === "none" ? ["pending", "Revoked"] : DELIVERY[o.fulfilment]
  return <Pill state={state} label={label} />
}
export const orderRow = (o: OrderRow) => ({ key: o.id, cells: [<strong key="n">#{o.number}</strong>, o.name, o.books, shortDate(o.created_at), gbp(o.total), <Pill key="p" state={o.status} />, <Delivery key="d" o={o} />, <Go key="g" href={`/orders/${o.id}`} about={`order ${o.number}`}>View</Go>] })
