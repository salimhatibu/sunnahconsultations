export type StreamVideo = { uid: string; readyToStream: boolean; duration: number; status: { state: string; errorReasonText?: string } }
export type Stream = {
  /** Where the browser sends a file itself, in resumable parts. */
  createUpload(input: { size: number; name: string; origins: string[] }): Promise<{ uid: string; uploadUrl: string }>
  copy(url: string, name: string, origins: string[]): Promise<string>
  video(uid: string): Promise<StreamVideo>
  setPrivate(uid: string, locked: boolean): Promise<void>
  token(uid: string, seconds: number): Promise<string>
  remove(uid: string): Promise<void>
}
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))

export function streamClient(c: { accountId: string; token: string; base?: string }): Stream {
  const root = `${c.base || "https://api.cloudflare.com/client/v4"}/accounts/${c.accountId}/stream`
  const auth = { authorization: `Bearer ${c.token}` }
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${root}${path}`, { method, headers: { ...auth, "content-type": "application/json" }, signal: AbortSignal.timeout(20_000), ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
    const json = (await res.json().catch(() => ({}))) as { result?: T; errors?: unknown }
    if (!res.ok) throw new Error(`Stream replied ${res.status}: ${JSON.stringify(json.errors ?? json).slice(0, 300)}`)
    return json.result as T
  }
  return {
    async createUpload({ size, name, origins }) {
      const meta = [`name ${b64(name.slice(0, 200))}`, "requiresignedurls", `maxDurationSeconds ${b64(String(6 * 3600))}`, `expiry ${b64(new Date(Date.now() + 24 * 3600_000).toISOString())}`, `allowedorigins ${b64(origins.join(","))}`].join(",")
      const res = await fetch(`${root}?direct_user=true`, { method: "POST", headers: { ...auth, "tus-resumable": "1.0.0", "upload-length": String(size), "upload-metadata": meta }, signal: AbortSignal.timeout(20_000) })
      const uploadUrl = res.headers.get("location"), uid = res.headers.get("stream-media-id")
      if (!res.ok || !uploadUrl || !uid) throw new Error(`Stream refused the upload (${res.status}): ${(await res.text()).slice(0, 200)}`)
      return { uid, uploadUrl }
    },
    copy: async (url, name, origins) => (await call<{ uid: string }>("POST", "/copy", { url, meta: { name }, requireSignedURLs: true, allowedOrigins: origins })).uid,
    video: (uid) => call("GET", `/${uid}`),
    setPrivate: async (uid, locked) => void (await call("POST", `/${uid}`, { uid, requireSignedURLs: locked })),
    token: async (uid, seconds) => (await call<{ token: string }>("POST", `/${uid}/token`, { exp: Math.floor(Date.now() / 1000) + seconds })).token,
    remove: async (uid) => void (await call("DELETE", `/${uid}`)),
  }
}
