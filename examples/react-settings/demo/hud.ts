// Demo only: shows the running Gherkin step on the page, so the recorded video reads like the spec.
import { test } from "plainsteps"
import { createBdd } from "playwright-bdd"

const { BeforeStep, After } = createBdd(test)

// A closed shadow root keeps the HUD out of Playwright's reach, so "I don't see" never finds it.
const show = ({ text, color }: { text: string; color: string }) => {
  const w = window as unknown as { __hud?: HTMLElement }
  if (!w.__hud) {
    const host = document.createElement("div")
    host.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99999;pointer-events:none"
    document.body.append(host)
    const hud = document.createElement("div")
    hud.style.cssText = "padding:10px 14px;font:600 14px/1.4 ui-monospace,monospace;color:#fff;white-space:pre-wrap"
    host.attachShadow({ mode: "closed" }).append(hud)
    w.__hud = hud
  }
  w.__hud.style.background = color
  w.__hud.textContent = text
}

let current = ""

BeforeStep(async ({ page, $step }) => {
  current = $step.title
  await page.evaluate(show, { text: `▶ ${$step.title}`, color: "#1f2937" }).catch(() => {})
})

After(async ({ page, $testInfo }) => {
  const ok = $testInfo.status === "passed"
  const message = ok ? "✓ all steps green" : `✗ ${current}\n  failed: the app doesn't do this yet`
  await page.evaluate(show, { text: message, color: ok ? "#15803d" : "#b91c1c" }).catch(() => {})
  await page.waitForTimeout(1500)
})
