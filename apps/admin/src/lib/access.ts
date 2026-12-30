import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose"

const keySets = new Map<string, JWTVerifyGetKey>()
function token(headers: Headers): string | null {
  const header = headers.get("cf-access-jwt-assertion")?.trim()
  return header || /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(headers.get("cookie") ?? "")?.[1]?.trim() || null
}
/**
 * Who is signed in, according to a token signed by Cloudflare Access. There is
 * no switch to turn this off: with Access not set up, nobody gets in.
 */
export async function adminEmail(headers: Headers, env: Record<string, string | undefined>, keys?: JWTVerifyGetKey): Promise<string | null> {
  const team = env.ACCESS_TEAM_DOMAIN?.trim(), audience = env.ACCESS_AUD?.trim(), jwt = token(headers)
  if (!team || !audience || !jwt) return null
  const issuer = `https://${team}`
  if (!keySets.has(issuer)) keySets.set(issuer, createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`)))
  try {
    const { payload } = await jwtVerify(jwt, keys ?? (keySets.get(issuer) as JWTVerifyGetKey), { issuer, audience, algorithms: ["RS256"], requiredClaims: ["exp"] })
    return typeof payload.email === "string" && payload.email ? payload.email : null
  } catch {
    return null
  }
}
