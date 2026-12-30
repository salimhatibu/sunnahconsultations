import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

const config = [
  ...nextVitals, ...nextTs,
  { settings: { next: { rootDir: ["apps/web", "apps/admin"] }, react: { version: "19.2" } } },
  { rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }], "@next/next/no-html-link-for-pages": "off" } },
  { ignores: ["**/.next/**", "**/.open-next/**", "**/.wrangler/**", "**/cloudflare-env.d.ts", "**/next-env.d.ts", "**/public/**"] },
]
export default config
