// In a Worker, settings and secrets appear in process.env. `next dev` runs in Node, so this does the same there.
import { existsSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"

export function loadDevVars() {
  const { unstable_readConfig } = createRequire(join(process.cwd(), "package.json"))("wrangler")
  if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars")
  for (const [key, value] of Object.entries(unstable_readConfig({ config: "wrangler.jsonc" }).vars ?? {})) process.env[key] ??= String(value)
}
