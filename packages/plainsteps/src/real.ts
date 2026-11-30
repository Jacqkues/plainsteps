import { expect, type Locator, type Page } from "@playwright/test"
import { splitPath, type Driver } from "./driver.js"

const exact = (name: string) => ({ name, exact: true })
const text = async (el: Locator) => ((await el.textContent()) ?? "").trim()

type Scope = Page | Locator
type Locate = (name: string, scope: Scope) => Locator

const ROWS = 'li, tr, [role="row"], [role="listitem"]'
const CLOSED_SECTION = '[aria-expanded="false"]:not([aria-haspopup])'

/**
 * Drives a real browser with Playwright: accessible roles and names, real clicks and keystrokes.
 * Like the bridge, it finds a component behind a closed tab or section, and refuses a name that
 * is in more than one place.
 */
export class RealDriver implements Driver {
  constructor(
    private page: Page,
    private timeout = 5_000,
  ) {}

  async goto(path: string) {
    await this.page.goto(path)
  }

  /**
   * Waits for open and close transitions to end. While one runs, the old panel is still on screen
   * (inert, with data-ending-style) and the new one is not yet: looking then finds the wrong one.
   */
  private async settle() {
    await this.page
      .waitForFunction(() => !document.querySelector("[data-starting-style], [data-ending-style]"), null, {
        timeout: 2_000,
        polling: "raf",
      })
      .catch(() => {})
  }

  /** Clicks like a person, then lets the transition it started finish. */
  private async click(target: Locator) {
    await target.click()
    await this.settle()
  }

  // ── Finding things ────────────────────────────────────────────────────────

  private field: Locate = (name, scope) =>
    scope
      .getByRole("textbox", exact(name))
      .or(scope.getByRole("spinbutton", exact(name)))
      .or(scope.getByRole("combobox", exact(name)))
      .or(scope.getByRole("slider", exact(name)))

  private toggle: Locate = (name, scope) =>
    scope
      .getByRole("switch", exact(name))
      .or(scope.getByRole("checkbox", exact(name)))
      .or(scope.getByRole("radio", exact(name)))

  private button: Locate = (name, scope) =>
    scope
      .getByRole("button", exact(name))
      .or(scope.getByRole("tab", exact(name)))
      .or(scope.getByRole("menuitem", exact(name)))
      .or(scope.getByRole("link", exact(name)))

  private row: Locate = (name, scope) => scope.locator(ROWS).filter({ hasText: name })

  /** Selects a tab or expands a section by its name, and returns the panel it shows, or null. */
  private async openPlace(name: string, scope: Scope): Promise<Locator | null> {
    const panelOf = async (trigger: Locator) => {
      const id = await trigger.getAttribute("aria-controls")
      return id ? this.page.locator(`[id="${id}"]`) : this.page.locator("body")
    }
    const tab = scope.getByRole("tab", exact(name)).filter({ visible: true })
    if (await tab.count()) {
      if ((await tab.first().getAttribute("aria-selected")) !== "true") await this.click(tab.first())
      return panelOf(tab.first())
    }
    for (const candidate of await scope.locator("[aria-expanded]").filter({ hasText: name, visible: true }).all()) {
      if ((await text(candidate)) !== name) continue
      if ((await candidate.getAttribute("aria-expanded")) !== "true") await this.click(candidate)
      return panelOf(candidate)
    }
    return null
  }

  /** Opens a place, looking behind the other tabs when it isn't on the current one. */
  private async reveal(place: string, path: string, scope: Scope): Promise<Locator> {
    const panel = await this.openPlace(place, scope)
    if (panel) return panel
    for (const tab of await this.page.getByRole("tab").filter({ visible: true }).all()) {
      if ((await tab.getAttribute("aria-selected")) === "true") continue
      await this.click(tab)
      const found = await this.openPlace(place, scope)
      if (found) return found
    }
    throw new Error(`real browser: no tab or section named "${place}" in "${path}".`)
  }

  /** Finds exactly one visible element for a path like "Notifications > Email > Weekly digest". */
  private async find(path: string, locate: Locate): Promise<Locator> {
    const { places, target } = splitPath(path)
    let scope: Scope = this.page
    for (const place of places) scope = await this.reveal(place, path, scope)
    const visible = () => locate(target, scope).filter({ visible: true })

    const count = await visible().count()
    if (count === 1) return visible()
    if (count > 1)
      throw new Error(
        `real browser: "${target}" names ${count} visible elements. Put its place first, like "Section > ${target}".`,
      )
    if (places.length) throw new Error(`real browser: nothing named "${target}" in "${places.join(" > ")}".`)

    // Not on screen: look behind every tab and every closed section, one at a time.
    const hits: { tab?: Locator; section?: Locator; where: string }[] = []
    const tabs = await this.page.getByRole("tab").filter({ visible: true }).all()
    for (const tab of tabs.length ? tabs : [undefined]) {
      if (tab && (await tab.getAttribute("aria-selected")) !== "true") {
        await this.click(tab)
        await this.settle()
      }
      const tabName = tab ? await text(tab) : ""
      if (await visible().count()) hits.push({ tab, where: tabName })
      // Pin each section by id: a locator on aria-expanded="false" stops matching once it opens.
      const ids = await this.page
        .locator(CLOSED_SECTION)
        .filter({ visible: true })
        .evaluateAll((els) => els.map((el) => el.id).filter(Boolean))
      for (const section of ids.map((id) => this.page.locator(`[id="${id}"]`))) {
        if (!(await section.isVisible())) continue
        await this.click(section)
        if (await visible().count())
          hits.push({ tab, section, where: [tabName, await text(section)].filter(Boolean).join(" > ") })
        await this.click(section)
      }
    }
    if (hits.length > 1)
      throw new Error(
        `real browser: "${target}" is in ${hits.length} places: ${hits.map((h) => h.where).join(", ")}. ` +
          `Put the one you mean first, like "${hits[0].where} > ${target}".`,
      )
    if (hits.length === 0)
      throw new Error(`real browser: nothing named "${target}" on the page, even behind closed tabs and sections.`)
    const [hit] = hits
    if (hit.tab) await this.click(hit.tab)
    if (hit.section) await this.click(hit.section)
    return visible()
  }

  // ── Steps ─────────────────────────────────────────────────────────────────

  async type(label: string, value: string) {
    const input = await this.find(label, (name, scope) => scope.getByRole("textbox", exact(name)))
    await input.fill("")
    await input.pressSequentially(value)
  }

  async choose(label: string, option: string) {
    const trigger = await this.find(label, (name, scope) =>
      scope.getByRole("combobox", exact(name)).or(scope.getByRole("listbox", exact(name))),
    )
    if ((await trigger.getAttribute("role")) === "combobox") await this.click(trigger)
    await this.click(this.page.getByRole("option", exact(option)).filter({ visible: true }))
  }

  async setChecked(label: string, checked: boolean) {
    const toggle = await this.find(label, this.toggle)
    if ((await toggle.isChecked()) !== checked) await this.click(toggle)
    await expect(toggle).toBeChecked({ checked, timeout: this.timeout })
  }

  async press(name: string) {
    await this.click(await this.find(name, this.button))
  }

  /** A row's own button, or that item in the row's menu. */
  async pressOn(rowName: string, buttonName: string) {
    const row = (await this.find(rowName, (name, scope) => this.row(name, scope).first())).first()
    const direct = row.getByRole("button", { name: buttonName })
    if (await direct.count()) return this.click(direct.first())
    await this.click(row.locator("[aria-haspopup]").first())
    await this.click(this.page.getByRole("menuitem", { name: buttonName }).filter({ visible: true }).first())
  }

  async open(path: string) {
    let scope: Scope = this.page
    for (const place of path.split(">").map((part) => part.trim())) scope = await this.reveal(place, path, scope)
  }

  /** A field's value when one has this label; otherwise, like the bridge, the text of the row it names. */
  async expectValue(label: string, value: string) {
    const visibleField = this.field(label, this.page).filter({ visible: true })
    const visibleRow = this.row(label, this.page).filter({ visible: true })
    let target: Locator
    if ((await visibleField.count()) === 1) target = visibleField
    else if (await visibleRow.count()) target = visibleRow.first()
    else {
      try {
        target = await this.find(label, this.field)
      } catch {
        target = (await this.find(label, (name, scope) => this.row(name, scope).first())).first()
      }
    }
    const tag = await target.evaluate((el) => el.tagName.toLowerCase())
    await (tag === "input" || tag === "textarea"
      ? expect(target).toHaveValue(value, { timeout: this.timeout })
      : expect(target).toContainText(value, { timeout: this.timeout }))
  }

  async expectChecked(label: string, checked: boolean) {
    const toggle = await this.find(label, this.toggle)
    await expect(toggle).toBeChecked({ checked, timeout: this.timeout })
  }

  async expectDisabled(label: string, disabled: boolean) {
    const target = await this.find(label, (name, scope) =>
      this.button(name, scope).or(this.field(name, scope)).or(this.toggle(name, scope)),
    )
    await (disabled
      ? expect(target).toBeDisabled({ timeout: this.timeout })
      : expect(target).toBeEnabled({ timeout: this.timeout }))
  }

  async see(value: string, visible: boolean) {
    const locator = this.page.getByText(value, { exact: false }).first()
    await (visible
      ? expect(locator).toBeVisible({ timeout: this.timeout })
      : expect(locator).toBeHidden({ timeout: this.timeout }))
  }
}
