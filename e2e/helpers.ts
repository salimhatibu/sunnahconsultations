import { expect, type Page } from "@playwright/test"

export const PASSWORD = "local test password"
export const unique = () => `test-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
/** The bot check fills in its answer a moment after the form appears. */
export const human = (page: Page) => expect(page.locator('[name="cf-turnstile-response"]').first()).toHaveValue(/.+/, { timeout: 20_000 })

/** Creates a test account on the local site and lands on `next`. */
export async function signUp(page: Page, next = "/account", name = "Test Listener") {
  await page.goto(`http://localhost:3000/account/sign-up?next=${encodeURIComponent(next)}`)
  await page.getByLabel("Full name").fill(name)
  await page.getByLabel("Email address").fill(unique())
  await page.getByLabel("Create a password").fill(PASSWORD)
  await human(page)
  await page.getByRole("button", { name: /Create account/ }).click()
  await page.waitForURL(`http://localhost:3000${next}`)
}
