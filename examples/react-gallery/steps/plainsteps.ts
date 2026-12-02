import { registerSteps, test } from "plainsteps"
import { createBdd } from "playwright-bdd"

export { test }
const bdd = createBdd(test)
registerSteps(bdd)

// @slow: the page animates like a real app, with 400 ms transitions on panels and popups.
bdd.Before({ tags: "@slow" }, async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { __slow: true }))
})
