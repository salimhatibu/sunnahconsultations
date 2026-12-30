const encoder = new TextEncoder()
const PBKDF2_ITERATIONS = 100_000

export const toHex = (buffer: ArrayBuffer | Uint8Array) => [...new Uint8Array(buffer as ArrayBuffer)].map((b) => b.toString(16).padStart(2, "0")).join("")
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16))

/** Constant-time comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export const sha256 = async (value: string) => toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)))

/** A secret for a cookie or link: 32 random bytes. Only its hash is stored, unless the link must be shown again. */
export const randomToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)))

export async function hmac(secret: string | Uint8Array, message: string): Promise<Uint8Array> {
  const raw = typeof secret === "string" ? encoder.encode(secret) : secret
  const key = await crypto.subtle.importKey("raw", raw as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)))
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"])
  return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" }, key, 256))
}

/** Stored as `pbkdf2$<iterations>$<salt>$<hash>`, so the cost can rise later without breaking old passwords. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt)}$${await pbkdf2(password, salt, PBKDF2_ITERATIONS)}`
}

/** With no stored hash it still does the work, so timing does not reveal which emails have accounts. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [scheme, rounds, salt, hash] = (stored ?? `pbkdf2$${PBKDF2_ITERATIONS}$${"0".repeat(32)}$none`).split("$")
  const n = Number(rounds)
  if (scheme !== "pbkdf2" || !salt || !hash || !Number.isInteger(n) || n < 1 || n > 1_000_000) return false
  return safeEqual(await pbkdf2(password, fromHex(salt), n), hash)
}
