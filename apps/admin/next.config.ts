import type { NextConfig } from "next"
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare"
import { loadDevVars } from "../../scripts/dev-vars.mjs"

// Gives `next dev` the bindings in wrangler.jsonc. Both apps share one local database.
if (process.env.NODE_ENV === "development") {
  loadDevVars()
  initOpenNextCloudflareForDev({ persist: { path: "../../.wrangler/state/v3" } })
}

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  transpilePackages: ["@sc/db", "@sc/shared", "@sc/ui"],
  allowedDevOrigins: ["127.0.0.1"],
}
export default config
