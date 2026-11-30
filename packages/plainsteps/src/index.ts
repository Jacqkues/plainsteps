import { test as base } from "playwright-bdd"
import { BridgeDriver } from "./bridge.js"
import type { Driver, Mode } from "./driver.js"
import { RealDriver } from "./real.js"

export { BridgeDriver } from "./bridge.js"
export { RealDriver } from "./real.js"
export { AGENT_GLOBAL } from "./constants.js"
export type { Driver, Mode } from "./driver.js"

export type PlainstepsFixtures = {
  /** `bridge` (default) drives the UI SDK agent bridge, `real` drives the browser like a person. */
  plainstepsMode: Mode
  /** How long a Then step waits for the page to settle, in milliseconds. */
  plainstepsTimeout: number
  plainsteps: Driver
}

const envMode = process.env.PLAINSTEPS_MODE as Mode | undefined

/** Playwright's `test` with the plainsteps fixtures. Pass it to playwright-bdd's `createBdd`. */
export const test = base.extend<PlainstepsFixtures>({
  plainstepsMode: [envMode ?? "bridge", { option: true }],
  plainstepsTimeout: [5_000, { option: true }],
  plainsteps: async ({ page, plainstepsMode, plainstepsTimeout }, use) => {
    await use(
      plainstepsMode === "real"
        ? new RealDriver(page, plainstepsTimeout)
        : new BridgeDriver(page, plainstepsTimeout),
    )
  },
})

type StepFn = (pattern: string, fn: (fixtures: { plainsteps: Driver }, ...args: string[]) => Promise<void>) => unknown
type Bdd = { Given: StepFn; When: StepFn; Then: StepFn }

/** Every step plainsteps knows, as [English, French] patterns, for docs and for agents. */
export const stepCatalog = [
  ["I am on {string}", "je suis sur {string}"],
  ["I type {string} in {string}", "je saisis {string} dans {string}"],
  ["I choose {string} in {string}", "je choisis {string} dans {string}"],
  ["I check {string}", "je coche {string}"],
  ["I uncheck {string}", "je décoche {string}"],
  ["I press {string}", "j'appuie sur {string}"],
  ["I press {string} on {string}", "j'appuie sur {string} pour {string}"],
  ["I open {string}", "j'ouvre {string}"],
  ["{string} is {string}", "{string} vaut {string}"],
  ["{string} is checked", "{string} est coché/cochée"],
  ["{string} is not checked", "{string} n'est pas coché/cochée"],
  ["{string} is disabled", "{string} est désactivé/désactivée"],
  ["{string} is enabled", "{string} est activé/activée"],
  ["I see {string}", "je vois {string}"],
  ["I don't see {string}", "je ne vois pas {string}"],
] as const

/**
 * Registers the universal steps on playwright-bdd's `createBdd(test)`.
 * Components are named by their label, optionally with their place: "Notifications > Email > Weekly digest".
 */
export function registerSteps({ Given, When, Then }: Bdd) {
  const on = (step: StepFn, index: number, fn: (d: Driver, ...args: string[]) => Promise<void>) => {
    // Cucumber checks a step function's arity against its pattern, so no rest parameters here.
    const handler =
      fn.length === 3
        ? ({ plainsteps }: { plainsteps: Driver }, a: string, b: string) => fn(plainsteps, a, b)
        : ({ plainsteps }: { plainsteps: Driver }, a: string) => fn(plainsteps, a)
    for (const pattern of stepCatalog[index]) step(pattern, handler)
  }
  on(Given, 0, (d, path) => d.goto(path))
  on(When, 1, (d, text, label) => d.type(label, text))
  on(When, 2, (d, option, label) => d.choose(label, option))
  on(When, 3, (d, label) => d.setChecked(label, true))
  on(When, 4, (d, label) => d.setChecked(label, false))
  on(When, 5, (d, name) => d.press(name))
  on(When, 6, (d, button, row) => d.pressOn(row, button))
  on(When, 7, (d, path) => d.open(path))
  on(Then, 8, (d, label, value) => d.expectValue(label, value))
  on(Then, 9, (d, label) => d.expectChecked(label, true))
  on(Then, 10, (d, label) => d.expectChecked(label, false))
  on(Then, 11, (d, label) => d.expectDisabled(label, true))
  on(Then, 12, (d, label) => d.expectDisabled(label, false))
  on(Then, 13, (d, text) => d.see(text, true))
  on(Then, 14, (d, text) => d.see(text, false))
}
