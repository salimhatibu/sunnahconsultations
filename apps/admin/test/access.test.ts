import assert from "node:assert/strict"
import { test } from "node:test"
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose"
import { adminEmail } from "../src/lib/access.ts"

const env = { ACCESS_TEAM_DOMAIN: "team.cloudflareaccess.com", ACCESS_AUD: "aud-1" }
const issuer = `https://${env.ACCESS_TEAM_DOMAIN}`
const { privateKey, publicKey } = await generateKeyPair("RS256")
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" }] })
const sign = (o: { aud?: string; iss?: string; exp?: string; key?: CryptoKey } = {}) =>
  new SignJWT({ email: "admin@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(o.iss ?? issuer).setAudience(o.aud ?? "aud-1").setExpirationTime(o.exp ?? "5m").sign(o.key ?? privateKey)
const withToken = (t: string) => new Headers({ "cf-access-jwt-assertion": t })

test("the admin is locked when Access is not set up", async () => {
  const t = await sign()
  for (const e of [{}, { ...env, ACCESS_AUD: "" }, { ...env, ACCESS_TEAM_DOMAIN: "" }]) assert.equal(await adminEmail(withToken(t), e, keys), null)
})
test("only a current token signed by Access for this app gets in", async () => {
  assert.equal(await adminEmail(withToken(await sign()), env, keys), "admin@example.com")
  assert.equal(await adminEmail(new Headers({ cookie: `a=b; CF_Authorization=${await sign()}` }), env, keys), "admin@example.com")
  const other = await generateKeyPair("RS256")
  for (const bad of [await sign({ aud: "another-app" }), await sign({ iss: "https://evil.example" }), await sign({ exp: "-1m" }), await sign({ key: other.privateKey }), "nonsense"]) assert.equal(await adminEmail(withToken(bad), env, keys), null)
  assert.equal(await adminEmail(new Headers({ "cf-access-authenticated-user-email": "admin@example.com" }), env, keys), null)
})
