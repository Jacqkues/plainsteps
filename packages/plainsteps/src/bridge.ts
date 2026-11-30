import type { Page } from "@playwright/test"
import type { Driver } from "./driver.js"
import { AGENT_GLOBAL } from "./constants.js"

type Step = { ref: string; action: string; args?: unknown[] }
type ActResult = { ok: boolean; error?: { step: number; message: string } }
type Component = { ref: string; label?: string; disabled?: boolean; [key: string]: unknown }

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim()

/** Drives the page through the UI SDK agent bridge: no selectors, no clicks, one call per step. */
export class BridgeDriver implements Driver {
  constructor(
    private page: Page,
    private timeout = 5_000,
  ) {}

  async goto(path: string) {
    await this.page.goto(path)
    await this.page
      .waitForFunction((name) => name in window, AGENT_GLOBAL, { timeout: this.timeout })
      .catch(() => {
        throw new Error(
          `plainsteps: no agent bridge on ${path}. Call exposeAgent() from "plainsteps/expose" in your app.`,
        )
      })
  }

  private async act(steps: Step[]) {
    const result = await this.page.evaluate(
      async ({ name, steps }) => {
        const agent = (window as any)[name]
        const { ok, error } = await agent.act({ steps })
        return { ok, error } as ActResult
      },
      { name: AGENT_GLOBAL, steps },
    )
    if (!result.ok) throw new Error(`agent bridge: ${result.error?.message ?? "step failed"}`)
  }

  /** Then steps retry until the page settles, like Playwright's own web-first assertions. */
  private async eventually(check: () => Promise<void>) {
    const deadline = Date.now() + this.timeout
    for (;;) {
      try {
        return await check()
      } catch (error) {
        if (Date.now() > deadline) throw error
        await this.page.waitForTimeout(100)
      }
    }
  }

  private snapshot() {
    return this.page.evaluate((name) => (window as any)[name].snapshot() as Component[], AGENT_GLOBAL)
  }

  type(label: string, text: string) {
    return this.act([{ ref: label, action: "setValue", args: [text] }])
  }
  choose(label: string, option: string) {
    return this.act([{ ref: label, action: "setValue", args: [option] }])
  }
  setChecked(label: string, checked: boolean) {
    return this.act([{ ref: label, action: "setChecked", args: [checked] }])
  }
  async press(name: string) {
    // A button's exact text in an open dialog should resolve on its own (rule 5 of the bridge's
    // lookup), but beta.20 then presses `undefined`. Name the component holding the button instead.
    const wanted = normalize(name)
    const holder = (await this.snapshot()).find(
      (c) => Array.isArray(c.buttons) && c.buttons.some((b) => normalize(String(b)) === wanted),
    )
    if (holder) return this.act([{ ref: holder.ref, action: "press", args: [name] }])
    return this.act([{ ref: name, action: "press" }])
  }
  pressOn(row: string, button: string) {
    return this.act([{ ref: row, action: "press", args: [button] }])
  }
  open(path: string) {
    return this.act([{ ref: path, action: "open" }])
  }
  expectValue(label: string, value: string) {
    return this.eventually(() => this.act([{ ref: label, action: "expect", args: [value] }]))
  }
  expectChecked(label: string, checked: boolean) {
    return this.eventually(() => this.act([{ ref: label, action: "expect", args: [checked] }]))
  }
  expectDisabled(label: string, disabled: boolean) {
    return this.eventually(async () => {
      const wanted = normalize(label)
      const found = (await this.snapshot()).filter((c) => c.label && normalize(c.label) === wanted)
      if (found.length !== 1)
        throw new Error(`agent bridge: "${label}" names ${found.length} components in the snapshot.`)
      if (Boolean(found[0].disabled) !== disabled)
        throw new Error(`agent bridge: "${label}" is ${found[0].disabled ? "disabled" : "enabled"}.`)
    })
  }
  async see(text: string, visible: boolean) {
    // Plain text is not a component, so both modes read it from the page.
    const { expect } = await import("@playwright/test")
    const locator = this.page.getByText(text, { exact: false }).first()
    await (visible ? expect(locator).toBeVisible() : expect(locator).toBeHidden())
  }
}
