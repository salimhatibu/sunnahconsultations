// Server-side calls to RealtimeKit. The browser only ever gets a token for one person in one room.
export type RoomRole = "class-host" | "class-viewer" | "call-host" | "call-guest"
export type CloudRecording = { id: string; status: string; download_url: string | null; recording_duration?: number }
export type Realtime = {
  createMeeting(title: string): Promise<string>
  addParticipant(meetingId: string, person: { name: string; role: RoomRole; id: string }): Promise<string>
  endSession(meetingId: string): Promise<void>
  startRecording(meetingId: string): Promise<string>
  stopRecording(id: string): Promise<void>
  getRecording(id: string): Promise<CloudRecording>
}
/** Too many calls at once, or a passing failure. Worth trying again. */
export class RealtimeBusyError extends Error {}
export type RealtimeConfig = { accountId: string; appId: string; token: string; presets: Record<RoomRole, string>; base?: string }

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function realtimeClient(c: RealtimeConfig): Realtime {
  const request = (path: string, method: string, body?: unknown) =>
    fetch(`${c.base || "https://api.cloudflare.com/client/v4"}/accounts/${c.accountId}/realtime/kit/${c.appId}${path}`, {
      method, headers: { authorization: `Bearer ${c.token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(15_000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  /** A whole class joins at once, so refusals for being busy are retried, spread out so they don't return together. */
  async function call<T>(method: string, path: string, body?: unknown, waits = [0, 400, 1200, 2500]): Promise<T> {
    let last = ""
    for (const wait of waits) {
      if (wait) await pause(wait + Math.random() * wait)
      let res: Response
      try { res = await request(path, method, body) } catch (error) { last = String(error); continue }
      const json = (await res.json().catch(() => ({}))) as { data?: T; errors?: unknown }
      if (res.ok) return json.data as T
      last = `RealtimeKit replied ${res.status}: ${JSON.stringify(json.errors ?? json).slice(0, 300)}`
      if (res.status !== 429 && res.status < 500) throw new Error(last)
    }
    throw new RealtimeBusyError(last)
  }
  return {
    createMeeting: async (title) => (await call<{ id: string }>("POST", "/meetings", { title: title.slice(0, 120) })).id,
    async addParticipant(meetingId, p) {
      const data = await call<{ token?: string; authToken?: string }>("POST", `/meetings/${meetingId}/participants`, { name: p.name.slice(0, 60), preset_name: c.presets[p.role], custom_participant_id: p.id })
      const token = data?.token ?? data?.authToken
      if (!token) throw new Error("RealtimeKit returned no participant token.")
      return token
    },
    async endSession(meetingId) {
      const res = await request(`/meetings/${meetingId}/active-session/kick-all`, "POST")
      if (res.ok) return
      const detail = await res.text().catch(() => "")
      // Nobody is in the room any more, which is what this is after.
      if (res.status === 404 && detail.includes("No active session")) return
      throw new Error(`RealtimeKit could not end the session (${res.status}): ${detail.slice(0, 200)}`)
    },
    // Never retried: a second start would fail, or record twice.
    startRecording: async (meetingId) => (await call<{ id: string }>("POST", "/recordings", { meeting_id: meetingId, max_seconds: 4 * 3600 }, [0])).id,
    stopRecording: async (id) => void (await call("PUT", `/recordings/${id}`, { action: "stop" })),
    getRecording: (id) => call<CloudRecording>("GET", `/recordings/${id}`),
  }
}
