import type { Locator, Page } from "@playwright/test"
/** What a step needs from the page. Both modes implement it, so a .feature never knows which one runs. */
export interface Driver {
  goto(path: string): Promise<void>

  // Values
  type(label: string, text: string): Promise<void>
  choose(label: string, option: string): Promise<void>
  chooseMany(label: string, options: string[]): Promise<void>
  chooseAlso(label: string, option: string): Promise<void>
  setProperty(label: string, property: string, value: string): Promise<void>
  clear(label: string): Promise<void>
  insert(label: string, text: string): Promise<void>
  attach(label: string, fileName: string): Promise<void>
  detach(label: string, fileName: string): Promise<void>

  // Toggles and items
  setChecked(label: string, checked: boolean): Promise<void>
  checkItem(container: string, item: string, checked: boolean): Promise<void>
  all(label: string, verb: AllVerb): Promise<void>
  expandItem(container: string, item: string, expanded: boolean): Promise<void>

  // Buttons, places, motion
  press(name: string): Promise<void>
  pressOn(row: string, button: string): Promise<void>
  open(path: string): Promise<void>
  close(path: string): Promise<void>
  move(label: string, verb: MoveVerb): Promise<void>
  moveTo(container: string, item: string, place: string): Promise<void>
  call(label: string, action: string, args: unknown[]): Promise<void>

  // Checks
  expectValue(label: string, value: string): Promise<void>
  expectEmpty(label: string, empty: boolean): Promise<void>
  expectHas(label: string, value: string, has: boolean): Promise<void>
  expectChecked(label: string, checked: boolean): Promise<void>
  expectPressed(label: string, pressed: boolean): Promise<void>
  expectOpen(label: string, open: boolean): Promise<void>
  expectExpanded(container: string, item: string, expanded: boolean): Promise<void>
  expectProperty(label: string, property: string, value: string): Promise<void>
  expectDisabled(label: string, disabled: boolean): Promise<void>
  see(text: string, visible: boolean): Promise<void>
  expectPattern(label: string, pattern: string): Promise<void>
}

export type Mode = "bridge" | "real"

/**
 * Waits for the transitions a step started to end, so the next Then reads the settled page.
 * UI SDK marks them with data-starting-style and data-ending-style, possibly a frame after React
 * commits: wait for a frame first, or the page can look settled before the transition begins.
 * Both drivers run it after every action. spec/RealStep.tla checks this protocol.
 */
export async function settle(page: Page) {
  await page
    .evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    .catch(() => {})
  await page
    .waitForFunction(() => !document.querySelector("[data-starting-style], [data-ending-style]"), null, {
      timeout: 2_000,
      polling: "raf",
    })
    .catch(() => {})
}

/** What "I see" looks for: visible text, or an image by its alternative text. Both modes share it. */
export function seen(page: Page, text: string): Locator {
  return page.getByText(text, { exact: false }).or(page.getByRole("img", { name: text })).first()
}
/** An element by its exact accessible name, whatever its role: a part of a component, like its button. */
export function named(page: Page, name: string): Locator {
  return page
    .getByRole("button", { name, exact: true })
    .or(page.getByRole("link", { name, exact: true }))
    .or(page.getByLabel(name, { exact: true }))
    .filter({ visible: true })
}
/** A labelled area of the page by its exact name: a region, a group, a list, like a board's column. */
export function place(page: Page, name: string): Locator {
  const exact = { name, exact: true }
  return page
    .getByRole("region", exact)
    .or(page.getByRole("group", exact))
    .or(page.getByRole("list", exact))
    .or(page.getByRole("navigation", exact))
    .filter({ visible: true })
}
export type AllVerb = "check" | "uncheck" | "expand" | "collapse"
export type MoveVerb = "next" | "previous" | "first" | "last" | "increment" | "decrement" | "play" | "pause"

/** Splits "Notifications > Email > Weekly digest" into places and the target. */
export function splitPath(path: string): { places: string[]; target: string } {
  const parts = path.split(">").map((part) => part.trim()).filter(Boolean)
  return { places: parts.slice(0, -1), target: parts.at(-1) ?? path }
}

/** "snap point" → "snapPoint", for state keys and set actions. */
export function camel(words: string): string {
  return words
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word, index) => (index ? word[0].toUpperCase() + word.slice(1) : word))
    .join("")
}

/** Reads a step argument: "true", "3", "30, 70", '{"x":1}' become a boolean, a number, a list, an object. */
export function parseArg(text: string): unknown {
  const trimmed = text.trim()
  if (trimmed === "true" || trimmed === "false") return trimmed === "true"
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) return Number(trimmed)
  if (/^[[{]/.test(trimmed)) {
    try {
      return JSON.parse(trimmed)
    } catch {}
  }
  if (trimmed.includes(", ")) return trimmed.split(", ").map(parseArg)
  return text
}

/** Writes a value the way a spec reads it: lists as "a, b", objects as JSON. */
export function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(formatValue).join(", ")
  if (value && typeof value === "object") return JSON.stringify(value)
  return String(value)
}

export class NotInRealMode extends Error {
  constructor(what: string) {
    super(
      `real browser: "${what}" has no person-level equivalent in plainsteps yet. ` +
        `Tag the scenario @bridge to run it through the agent bridge only.`,
    )
  }
}
