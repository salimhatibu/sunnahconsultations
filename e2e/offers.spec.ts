import { expect, test } from "@playwright/test"
import { signUp } from "./helpers.ts"

const ADMIN = "http://localhost:3001", WEB = "http://localhost:3000"
const stamp = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`

test.beforeEach(({ page }) => { page.on("dialog", (d) => d.accept()) })

test("a free book opens for a new account without paying, and can be reviewed", async ({ page }) => {
  test.setTimeout(120_000)
  const title = `Free Guide ${stamp()}`, words = `Very useful for us ${stamp()}.`
  await page.goto(`${ADMIN}/books/new`)
  await page.getByLabel("Book title").fill(title)
  await page.getByLabel("Price (GBP)").first().fill("0")
  await page.locator('input[type="file"][accept="application/pdf"]').first().setInputFiles("e2e/files/book.pdf")
  await expect(page.getByText("book.pdf uploaded")).toBeVisible({ timeout: 30_000 })
  await page.getByRole("button", { name: "Publish book" }).click()
  await page.waitForURL(/\/books\/book_/)

  await page.goto(`${WEB}/books`)
  await page.getByRole("link", { name: `Read free: ${title}` }).click()
  await page.getByRole("link", { name: /^Read free\s+→$/ }).click()
  await page.waitForURL("**/account/sign-in**")
  const book = `/books/${title.toLowerCase().replaceAll(" ", "-")}`
  await signUp(page, book.replace("/books/", "/read/"), "Test Reviewer")
  await expect(page.locator(".rd")).toBeVisible()

  await page.goto(WEB + book)
  await page.getByRole("button", { name: "Write a review" }).click()
  await page.locator(".star-input label").nth(3).click()
  await page.getByLabel("Headline (optional)").fill("Helpful")
  await page.getByLabel("Your review").fill(words)
  await page.getByRole("button", { name: "Post review" }).click()
  await expect(page.getByText("Your review will appear once it has been approved.")).toBeVisible()
  await expect(page.getByText(words)).toHaveCount(0)

  await page.goto(`${ADMIN}/reviews`)
  await page.locator("form", { hasText: words }).getByRole("button", { name: "Approve" }).click()
  await expect(page.getByText("Approved. It is on the book’s page now.")).toBeVisible()
  await page.goto(WEB + book)
  await expect(page.getByText(words)).toBeVisible()
  await expect(page.getByRole("img", { name: "4.0 out of 5 from 1 review" })).toBeVisible()

  // Taken down again, so later runs start clean.
  await page.goto(`${ADMIN}/reviews`)
  await page.locator("form", { hasText: words }).getByRole("button", { name: "Delete" }).click()
  await expect(page.locator("form", { hasText: words })).toHaveCount(0)
  await page.goto(`${ADMIN}/books`)
  await page.locator("article", { hasText: title }).getByRole("link", { name: "Edit book" }).click()
  await page.getByRole("button", { name: "Archive this book" }).click()
  await expect(page.getByRole("button", { name: "Move back to drafts" })).toBeVisible()
})

test("a discount link takes money off the bag, and a paused code stops working", async ({ page }) => {
  test.setTimeout(90_000)
  const code = `T${stamp()}`.toUpperCase()
  await page.goto(`${ADMIN}/promotions`)
  const fresh = page.locator("section", { hasText: "New promotion" })
  await fresh.getByLabel("Code", { exact: true }).fill(code)
  await fresh.getByLabel("Percent off").fill("50")
  await fresh.getByRole("button", { name: "Add promotion" }).click()
  await expect(page.locator("summary", { hasText: code })).toContainText("Live")

  await page.goto(`${WEB}/promo/${code}`)
  await page.waitForURL(`${WEB}/books`)
  await page.goto(`${WEB}/books/before-the-nikah`)
  await page.getByRole("button", { name: /Add to bag/ }).click()
  await page.waitForURL("**/bag")
  await expect(page.getByText(`Code ${code} applied.`)).toBeVisible()
  await expect(page.getByText("−£4.50")).toBeVisible()

  await page.goto(`${ADMIN}/promotions`)
  const row = page.locator("details", { hasText: code })
  await row.locator("summary").click()
  await row.getByRole("button", { name: "Pause" }).click()
  await expect(row.locator("summary")).toContainText("Paused")
  await page.goto(`${WEB}/bag`)
  await expect(page.getByText(`Code ${code} doesn’t apply to this bag.`)).toBeVisible()

  await page.goto(`${ADMIN}/promotions`)
  await row.locator("summary").click()
  await row.getByRole("button", { name: "Delete" }).click()
  await expect(page.locator("details", { hasText: code })).toHaveCount(0)
})
