import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

// Automated WCAG 2.2 AA rules. They catch contrast, labels, roles and small targets, not everything a person would.
const WEB = ["/", "/classes", "/classes/repelling-discord", "/recordings", "/recordings/rebuilding-trust-after-conflict", "/books", "/books/the-marriage-journal", "/duroos", "/about", "/counselling", "/bag", "/account/sign-in", "/account/sign-up", "/privacy"]
const ADMIN = ["/", "/bookings", "/availability", "/classes", "/classes/new", "/recordings", "/recordings/new", "/books", "/books/new", "/orders", "/promotions", "/reviews", "/earnings", "/subscribers", "/subscribers/compose", "/emails", "/faqs", "/settings"]
for (const [site, base, paths] of [["site", "http://localhost:3000", WEB], ["admin", "http://localhost:3001", ADMIN]] as const)
  for (const path of paths)
    test(`accessibility rules: ${site} ${path}`, async ({ browser }) => {
      const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" })).newPage()
      const found: string[] = []
      await page.goto(base + path)
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 })
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude("nextjs-portal").analyze()
        for (const v of violations) found.push(`${width}px ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} (${n.any[0]?.message.slice(0, 130) ?? ""})`).join(" ; ")}`)
      }
      expect(found).toEqual([])
    })
