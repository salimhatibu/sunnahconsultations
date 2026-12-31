import { newId } from "@sc/shared"
import type { Booking } from "./bookings.ts"
import { getClass, type LiveClass, type Registration } from "./classes.ts"
import { all, iso, one, run, type D1 } from "./client.ts"
import type { Realtime } from "./realtime.ts"
import { addClassRecording } from "./recordings.ts"

/** Opens a room once. Two people arriving together end up in the same one. */
async function roomFor(db: D1, rt: Realtime, table: "live_class" | "booking", row: { id: string; meeting_id: string | null }, title: string): Promise<string> {
  if (row.meeting_id) return row.meeting_id
  const made = await rt.createMeeting(title)
  await run(db, `UPDATE ${table} SET meeting_id = ?2 WHERE id = ?1 AND meeting_id IS NULL`, row.id, made)
  return (await one<{ meeting_id: string }>(db, `SELECT meeting_id FROM ${table} WHERE id = ?1`, row.id))?.meeting_id ?? made
}

/** Starts a class, or lets the teacher back in. */
export async function startClass(db: D1, rt: Realtime, id: string, hostName: string): Promise<string | null> {
  const c = await getClass(db, id)
  if (!c || !["scheduled", "live"].includes(c.status)) return null
  const token = await rt.addParticipant(await roomFor(db, rt, "live_class", c, c.title), { name: hostName, role: "class-host", id: `host-${c.id}` })
  await run(db, `UPDATE live_class SET status = 'live', started_at = COALESCE(started_at, ?2), updated_at = ?2 WHERE id = ?1 AND status IN ('scheduled','live')`, id, iso())
  return token
}
export async function endClass(db: D1, rt: Realtime, id: string): Promise<boolean> {
  const c = await getClass(db, id)
  if (!c || !(await run(db, `UPDATE live_class SET status = 'ended', ended_at = ?2, updated_at = ?2 WHERE id = ?1 AND status = 'live'`, id, iso()))) return false
  // The class is over either way. Failures here are logged and the empty room closes by itself.
  const finish = async (what: string, job: Promise<unknown>) => { try { await job } catch (error) { console.error(JSON.stringify({ message: `${what} failed`, class: id, error: String(error) })) } }
  if (c.rtk_recording_id) await finish("stop recording", stopClassRecording(db, rt, id))
  if (c.meeting_id) await finish("close room", rt.endSession(c.meeting_id))
  return true
}
export async function startClassRecording(db: D1, rt: Realtime, id: string): Promise<boolean> {
  const c = await getClass(db, id)
  // Claimed first, so pressing Record twice starts one recording.
  if (!c?.meeting_id || !(await run(db, `UPDATE live_class SET rtk_recording_id = 'starting' WHERE id = ?1 AND status = 'live' AND rtk_recording_id IS NULL`, id))) return false
  try {
    const rec = await rt.startRecording(c.meeting_id)
    await run(db, `UPDATE live_class SET rtk_recording_id = ?2 WHERE id = ?1`, id, rec)
    await addClassRecording(db, c, rec)
    return true
  } catch (error) {
    await run(db, `UPDATE live_class SET rtk_recording_id = NULL WHERE id = ?1 AND rtk_recording_id = 'starting'`, id)
    throw error
  }
}
export async function stopClassRecording(db: D1, rt: Realtime, id: string): Promise<void> {
  const c = await getClass(db, id)
  if (!c?.rtk_recording_id) return
  if (c.rtk_recording_id !== "starting") await rt.stopRecording(c.rtk_recording_id)
  await run(db, `UPDATE live_class SET rtk_recording_id = NULL WHERE id = ?1`, id)
}

export type ClassState = "waiting" | "live" | "ended" | "cancelled"
export const classState = (c: Pick<LiveClass, "status">): ClassState => (c.status === "live" ? "live" : c.status === "ended" ? "ended" : c.status === "cancelled" ? "cancelled" : "waiting")
export async function classForTicket(db: D1, token: string): Promise<{ reg: Registration; c: LiveClass } | null> {
  const reg = await one<Registration>(db, `SELECT * FROM class_registration WHERE join_token = ?1 AND status IN ('registered','cancelled')`, token)
  const c = reg && (await getClass(db, reg.class_id))
  // A single cancelled ticket (a refund) is no longer valid. Tickets to a cancelled class still explain what happened.
  return reg && c && (reg.status === "registered" || c.status === "cancelled") ? { reg, c } : null
}
export async function joinClass(db: D1, rt: Realtime | null, token: string): Promise<{ status: ClassState; authToken?: string; startsAt: string | null } | null> {
  const found = await classForTicket(db, token)
  if (!found) return null
  const { reg, c } = found, status = classState(c)
  if (status !== "live" || !c.meeting_id || !rt) return { status: status === "live" ? "waiting" : status, startsAt: c.starts_at }
  // One identity per ticket, so a shared link shows up as the same person.
  const authToken = await rt.addParticipant(c.meeting_id, { name: reg.name, role: "class-viewer", id: reg.id })
  await run(db, `UPDATE class_registration SET joined_at = COALESCE(joined_at, ?2) WHERE id = ?1`, reg.id, iso())
  return { status, authToken, startsAt: c.starts_at }
}

export type Question = { id: string; name: string; body: string; answered_at: string | null; created_at: string }
export async function askQuestion(db: D1, token: string, body: string): Promise<boolean> {
  const found = await classForTicket(db, token)
  if (!found || found.c.status !== "live" || found.reg.status !== "registered") return false
  await run(db, `INSERT INTO class_question (id, class_id, registration_id, name, body, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`, newId("q"), found.c.id, found.reg.id, found.reg.name, body, iso())
  return true
}
export const listQuestions = (db: D1, classId: string) => all<Question>(db, `SELECT id, name, body, answered_at, created_at FROM class_question WHERE class_id = ?1 ORDER BY answered_at IS NOT NULL, created_at`, classId)
export const markQuestion = (db: D1, classId: string, id: string, answered: boolean) => run(db, `UPDATE class_question SET answered_at = ?3 WHERE id = ?2 AND class_id = ?1`, classId, id, answered ? iso() : null)

/** A private counselling room. There is no way to record one. */
export async function joinCall(db: D1, rt: Realtime, b: Booking, who: "coach" | "client", name: string): Promise<string> {
  const room = await roomFor(db, rt, "booking", b, "Private session")
  // A couple may join from two devices with the same link, so each visit is its own participant.
  return rt.addParticipant(room, { name, role: who === "coach" ? "call-host" : "call-guest", id: `${who}-${crypto.randomUUID()}` })
}
