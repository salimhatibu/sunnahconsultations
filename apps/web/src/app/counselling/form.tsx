"use client"
import { clock12, gbp, localDay, longDate, SITE_ZONE, zoneName } from "@sc/shared"
import { Field } from "@sc/ui"
import { useRouter } from "next/navigation"
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react"
import { useCard } from "@/components/card-form"
import { Turnstile } from "@/components/turnstile"
import { useReady } from "@/components/use-ready"
import type { PayConfig } from "@/lib/server"
import { holdSession, letGo } from "./actions"

const PER_PAGE = 5
type Who = "individual" | "couple"
type Hold = { paymentId: string; clientSecret: string; amount: number; holdExpiresAt: string }
type Props = { slots: string[]; prices: Record<Who, number | null>; policy: string; config: PayConfig; siteKey: string }
const never = () => () => {}

export function BookingForm({ slots, prices, policy, config, siteKey }: Props) {
  const router = useRouter()
  const ready = useReady()
  const { fields, pay } = useCard(config)
  const zone = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || SITE_ZONE, () => SITE_ZONE)
  const days = [...new Set(slots.map((s) => localDay(new Date(s))))]
  const [who, setWho] = useState<Who>(prices.couple ? "couple" : "individual")
  const [page, setPage] = useState(0)
  const [picked, setDay] = useState(days[0])
  const [slot, setSlot] = useState("")
  const [person, setPerson] = useState({ name: "", email: "" })
  const [hold, setHold] = useState<Hold | null>(null)
  const [left, setLeft] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; n: number } | null>(null)
  const day = days.includes(picked) ? picked : days[0]
  const shown = days.slice(page * PER_PAGE, (page + 1) * PER_PAGE)
  const times = slots.filter((s) => localDay(new Date(s)) === day)
  const chosen = times.includes(slot) ? slot : ""
  const noon = (d: string) => new Date(`${d}T12:00:00Z`)
  const away = Boolean(chosen) && clock12(chosen, zone) !== clock12(chosen)
  const fail = (text: string) => { setError({ text, n: Date.now() }); setBusy(false) }

  useEffect(() => {
    if (!hold) return
    const tick = () => setLeft(Math.max(0, Math.round((new Date(hold.holdExpiresAt).getTime() - Date.now()) / 1000)))
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [hold])

  async function request(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    if (!chosen) return fail("Please choose a day and time.")
    setPerson({ name: String(form.get("name")), email: String(form.get("email")) })
    setBusy(true); setError(null)
    try {
      const r = await holdSession(form)
      if ("error" in r) { if (r.taken) { setSlot(""); router.refresh() } return fail(r.error) }
      setLeft(900); setHold(r); setBusy(false)
    } catch { fail("We lost the connection. Please try again.") }
  }
  async function finish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!hold || busy) return
    setBusy(true); setError(null)
    try {
      const problem = await pay(hold.clientSecret, String(new FormData(e.currentTarget).get("card-name") || person.name), person.email)
      if (problem) return fail(problem)
      router.push(`/counselling/done?payment=${hold.paymentId}`)
    } catch { fail("We lost the connection. Please check your email before paying again.") }
  }
  async function back() {
    const id = hold?.paymentId
    setHold(null); setError(null)
    if (id) await letGo(id)
    router.refresh()
  }

  if (hold) return (
    <form method="post" onSubmit={finish} className="stack-form">
      <h2>Pay and send your request</h2>
      <dl className="sum">
        <div><dt>When</dt><dd>{longDate(slot)}<br />{clock12(slot)} {zoneName(slot)}{away ? <><br /><small>{longDate(slot, zone)}, {clock12(slot, zone)} your time</small></> : null}</dd></div>
        <div><dt>Attending</dt><dd>{who === "couple" ? "My spouse and I" : "Just me"}</dd></div>
        <div className="total"><dt>Total (GBP)</dt><dd>{gbp(hold.amount)}</dd></div>
      </dl>
      {left ? <p className="hint">We’re holding this time for you for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}.</p> : <p className="note bad" role="alert">Your hold has ended. Please go back and choose a time again.</p>}
      {fields}
      {error ? <p className="note bad" role="alert">{error.text}</p> : null}
      <button className="btn wide" disabled={busy || !left}>{busy ? "Please wait…" : `Pay ${gbp(hold.amount)}   →`}</button>
      <button type="button" className="link plain" disabled={busy} onClick={back}>←  Choose another time</button>
      <p className="hint">If we can’t confirm your time, you’ll be refunded in full.{policy ? ` ${policy}` : ""}</p>
    </form>
  )
  return (
    <form method="post" onSubmit={request} className="stack-form">
      <h2>Choose a session</h2>
      <fieldset className="field"><legend>Who will attend?</legend><div className="opts">
        {([["individual", "Just me"], ["couple", "My spouse and I"]] as const).filter(([k]) => prices[k]).map(([k, label]) => (
          <label key={k} className="opt"><input type="radio" name="attendance" value={k} checked={who === k} onChange={() => setWho(k)} /><span>{label}<small>{gbp(prices[k] as number, true)}</small></span></label>
        ))}
      </div></fieldset>
      <fieldset className="field"><legend>{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(noon(shown[0]))}</legend><div className="opts days">
        {shown.map((d) => (
          <label key={d} className="opt"><input type="radio" name="day" value={d} checked={d === day} onChange={() => { setDay(d); setSlot("") }} aria-label={longDate(noon(d))} /><span>{new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(noon(d))}<br />{Number(d.slice(8))}</span></label>
        ))}
      </div>
        {days.length > PER_PAGE ? <div className="pager"><button type="button" className="link plain" disabled={!page} onClick={() => { setPage(page - 1); setDay(days[(page - 1) * PER_PAGE]) }}>←  Earlier</button><button type="button" className="link plain" disabled={(page + 1) * PER_PAGE >= days.length} onClick={() => { setPage(page + 1); setDay(days[(page + 1) * PER_PAGE]) }}>Later  →</button></div> : null}
      </fieldset>
      <fieldset className="field"><legend>Available times · {zoneName(times[0] ?? noon(day))}</legend><div className="opts times">
        {times.map((t) => <label key={t} className="opt"><input type="radio" name="slot" value={t} checked={t === chosen} onChange={() => setSlot(t)} /><span>{clock12(t)}</span></label>)}
      </div>{away ? <p className="hint" role="status">That’s {clock12(chosen, zone)} on {longDate(chosen, zone)} where you are.</p> : null}</fieldset>
      <input type="hidden" name="timezone" value={zone} />
      <Field id="name" label="Full name" placeholder="Your full name" autoComplete="name" required maxLength={100} defaultValue={person.name} />
      <Field id="email" label="Email address" type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} defaultValue={person.email} />
      <Turnstile siteKey={siteKey} turn={error?.n} />
      {error ? <p className="note bad" role="alert">{error.text}</p> : null}
      <button className="btn wide" disabled={!ready || busy}>{busy ? "Holding your time…" : "Request session   →"}</button>
      <p className="hint">Next, you’ll pay {gbp(prices[who] ?? 0, true)} to send your request.</p>
    </form>
  )
}
