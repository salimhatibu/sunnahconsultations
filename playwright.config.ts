import { defineConfig } from "@playwright/test"
// Needs `pnpm dev` and `pnpm stripe:stub` running. CHROME points at an installed Chromium when Playwright's own is missing.
export default defineConfig({
  testDir: "e2e", fullyParallel: true, workers: 3, timeout: 40_000, reporter: "list",
  use: { baseURL: "http://localhost:3000", locale: "en-GB", timezoneId: "Africa/Nairobi", launchOptions: { executablePath: process.env.CHROME || undefined } },
})
