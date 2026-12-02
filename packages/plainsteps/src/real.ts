import { expect, type Locator, type Page } from "@playwright/test"
import { Behaviors } from "./behaviors.js"
import { BridgeDriver } from "./bridge.js"
import { camel, NotInRealMode, parseArg, seen, settle, splitPath, type AllVerb, type Driver, type MoveVerb } from "./driver.js"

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
  /** Reads what components report, for components no ARIA pattern describes. */
  private bridge: BridgeDriver
  private behaviors: Behaviors

  constructor(
    private page: Page,
    private timeout = 5_000,
  ) {
    this.bridge = new BridgeDriver(page, timeout)
    this.behaviors = new Behaviors(page, this.bridge)
  }

  /**
   * The ARIA way first, as a person's screen reader sees the page. When no ARIA pattern covers
   * the step, like the count of a ticket counter an app built itself, go through the parts UI
   * SDK's behaviors declare instead, if the app exposes the bridge.
   */
  private async orBehaviors<T>(aria: () => Promise<T>, behaviors: () => Promise<T>): Promise<T> {
    try {
      return await aria()
    } catch (error) {
      if (!(error instanceof NotInRealMode) || !(await this.behaviors.available())) throw error
      return behaviors()
    }
  }

  async goto(path: string) {
    this.behaviors.forget()
    await this.page.goto(path)
    // Let the app's modules load and render before the first step looks for anything.
    await this.page.waitForLoadState("networkidle").catch(() => {})
  }

  /**
   * Waits for open and close transitions to end. While one runs, the old panel is still on screen
   * (inert, with data-ending-style) and the new one is not yet: looking then finds the wrong one.
   */
  private settle() {
    return settle(this.page)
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
    // A component that is rendering now shows up in a moment: give it that before looking further.
    await visible().first().waitFor({ state: "visible", timeout: 1_000 }).catch(() => {})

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

  // ── What a name points to ─────────────────────────────────────────────────

  /** Anything a step can name, by its accessible name. */
  private any: Locate = (name, scope) =>
    ANY_ROLES.reduce<Locator>(
      (union, role, index) => (index ? union.or(scope.getByRole(role, exact(name))) : scope.getByRole(role, exact(name))),
      scope.getByRole(ANY_ROLES[0], exact(name)),
    )

  /**
   * The one element a name points to, and its ARIA role. When a combobox and its list share a name,
   * the role earlier in ANY_ROLES wins. A name can be the start of a longer one: "Order #4189".
   */
  private async named(label: string, locate: Locate = this.any) {
    if (locate === this.any && !label.includes(">")) {
      await this.any(label, this.page).filter({ visible: true }).first()
        .waitFor({ state: "visible", timeout: 1_000 }).catch(() => {})
      for (const role of ANY_ROLES) {
        const on = this.page.getByRole(role, exact(label)).filter({ visible: true })
        if ((await on.count()) === 1) return { el: on, role: await roleOf(on) }
      }
    }
    try {
      const el = await this.find(label, locate)
      return { el, role: await roleOf(el) }
    } catch (missing) {
      const start = new RegExp(`^${escape(splitPath(label).target)}\\b`)
      const loose = this.page.getByRole("button", { name: start }).or(this.page.getByRole("link", { name: start })).filter({ visible: true })
      if ((await loose.count()) === 1) return { el: loose, role: await roleOf(loose) }
      const labelled = await this.labelledComponent(label)
      if (labelled) return labelled
      throw missing
    }
  }

  /**
   * A component named on an element with no role, like a calendar labelled on its root while its
   * grid is named after the month: found through the bridge, then the one widget inside it.
   */
  private async labelledComponent(label: string): Promise<{ el: Locator; role: string } | null> {
    if (label.includes(">") || !(await this.behaviors.available())) return null
    const root = await this.behaviors.element(label).catch(() => null)
    if (!root) return null
    const own = await roleOf(root)
    if ((ANY_ROLES as string[]).includes(own)) return { el: root, role: own }
    for (const role of ANY_ROLES) {
      const inside = root.getByRole(role).filter({ visible: true })
      if ((await inside.count()) === 1) return { el: inside, role }
    }
    return null
  }

  private async valueOf(el: Locator, role: string): Promise<string> {
    switch (role) {
      case "textbox":
      case "spinbutton":
      case "searchbox":
        return (await isInput(el)) ? el.inputValue() : text(el)
      case "combobox":
        return (await isInput(el)) ? el.inputValue() : text(el)
      case "slider":
        return String(await sliderValue(el))
      case "meter":
      case "progressbar":
        return (await el.getAttribute("aria-valuenow")) ?? ""
      case "radiogroup":
        return names(el.getByRole("radio", { checked: true }))
      case "listbox":
        return names(el.getByRole("option", { selected: true }))
      case "tablist":
        return names(el.getByRole("tab", { selected: true }))
      case "tree":
        return names(el.getByRole("treeitem", { selected: true }))
      case "treegrid":
        return names(el.locator('[role="row"][aria-selected="true"] [role="rowheader"]'))
      case "grid":
        return names(el.locator('[role="gridcell"][aria-selected="true"]'))
      case "group": {
        if (await el.getByRole("spinbutton").count()) return segmentsValue(el)
        const field = el.getByRole("textbox")
        if ((await field.count()) === 1) return field.inputValue()
        const pressed = el.locator('[aria-pressed="true"]')
        if (await pressed.count()) return names(pressed)
        return names(el.getByRole("checkbox", { checked: true }))
      }
      case "separator":
        return (await el.getAttribute("aria-valuenow")) ?? ""
      case "navigation":
        return names(el.locator('[aria-expanded="true"]'))
      default:
        return text(el)
    }
  }

  // ── Values ────────────────────────────────────────────────────────────────

  /** Types in a field, or sets a slider, a radio group, a list or tabs to a value, like a person. */
  async type(label: string, value: string) {
    const { el, role } = await this.named(label)
    switch (role) {
      case "textbox":
      case "searchbox":
      case "spinbutton":
        if (await isInput(el)) {
          await el.fill(value)
          await el.press("Tab").catch(() => {})
        } else {
          await el.click()
          await this.page.keyboard.press("ControlOrMeta+A")
          await this.page.keyboard.type(value)
        }
        return
      case "slider":
      case "separator":
        return this.slide(el, Number(String(value).split(",")[0]))
      case "combobox":
        // A list's search box, like a command palette's: typing searches, it doesn't choose.
        if ((await isInput(el)) && (await this.searches(label))) {
          await el.fill(value)
          return this.settle()
        }
        return this.pick(el, role, value)
      case "group": {
        if (await el.getByRole("spinbutton").count()) return typeSegments(el, value)
        const field = el.getByRole("textbox")
        if ((await field.count()) === 1) {
          await field.fill(value)
          return field.press("Enter")
        }
        return this.pick(el, role, value)
      }
      default:
        return this.pick(el, role, value)
    }
  }

  /**
   * Arrow keys until the slider or the panel handle reads the value, the way a keyboard user sets one.
   * A horizontal separator moves with Up and Down; anything else with Left and Right, then Up and Down.
   */
  private async slide(el: Locator, target: number) {
    await el.focus()
    const horizontalHandle =
      (await roleOf(el)) === "separator" && (await el.getAttribute("aria-orientation")) === "horizontal"
    const axes = horizontalHandle ? [["ArrowDown", "ArrowUp"]] : [["ArrowRight", "ArrowLeft"], ["ArrowUp", "ArrowDown"]]
    let axis = 0
    for (let tries = 0; tries < 1_000; tries++) {
      const now = await sliderValue(el)
      if (now === target) return
      const [up, down] = axes[axis]
      await el.press(now < target ? up : down)
      // Some components update their value on the next frame.
      let after = await sliderValue(el)
      for (let wait = 0; wait < 10 && after === now; wait++) {
        await this.page.waitForTimeout(30)
        after = await sliderValue(el)
      }
      if (after === now) {
        if (axis + 1 < axes.length) {
          axis++
          continue
        }
        throw new Error(`real browser: "${await accessibleName(el)}" stops at ${now}, before ${target}.`)
      }
      if ((now < target) !== (after < target) && after !== target)
        throw new Error(`real browser: "${await accessibleName(el)}" steps from ${now} to ${after}, past ${target}.`)
    }
  }

  /** Whether the bridge reports a search for this component, like a command palette's query. */
  private async searches(label: string) {
    if (!(await this.behaviors.available())) return false
    const component = await this.bridge.component(label).catch(() => null)
    return !!component && "query" in component && !!component.actions?.includes("setQuery")
  }

  /** Picks one choice in a combobox, list, radio group, tab list, tree or table. */
  private async pick(el: Locator, role: string, choice: string, add = false) {
    const click = (target: Locator) =>
      add ? target.click({ modifiers: ["ControlOrMeta"] }).then(() => this.settle()) : this.click(target)
    switch (role) {
      case "combobox": {
        if (await isInput(el)) await el.fill(choice)
        else await this.click(el)
        const option = this.page.getByRole("option", exact(choice)).filter({ visible: true })
        if (await option.count()) return this.click(option.first())
        if (await isInput(el)) return el.press("Enter")
        throw new Error(`real browser: no option "${choice}" in ${await text(el)}.`)
      }
      case "listbox":
        return click(el.getByRole("option", exact(choice)))
      case "radiogroup": {
        const radio = el.getByRole("radio", exact(choice))
        // A rating's radios read "4 stars": "4" picks it.
        return click((await radio.count()) ? radio : el.getByRole("radio", { name: new RegExp(`^${escape(choice)}\\b`) }))
      }
      case "tablist":
        return click(el.getByRole("tab", exact(choice)))
      case "tree":
        return click(el.getByRole("treeitem", exact(choice)))
      case "grid": {
        // A calendar: "2026-10-20" is the cell named "Tuesday, October 20, 2026".
        const day = isoDate(choice)
        return click(day ? el.getByRole("gridcell", { name: new RegExp(`${escape(day)}$`) }) : el.getByRole("gridcell", exact(choice)))
      }
      case "treegrid":
        return click(el.getByRole("rowheader", exact(choice)))
      case "navigation":
        return click(el.getByRole("button", exact(choice)).or(el.getByRole("link", exact(choice))))
      default:
        throw new NotInRealMode(`choose ${choice} in a ${role}`)
    }
  }

  async choose(label: string, option: string) {
    const { el, role } = await this.named(label)
    return this.pick(el, role, option)
  }

  /** A list's choices, the first by a click and the others by Ctrl- or Cmd-click. */
  async chooseMany(label: string, options: string[]) {
    const { el, role } = await this.named(label)
    for (const [index, option] of options.entries()) await this.pick(el, role, option, index > 0)
  }

  async chooseAlso(label: string, option: string) {
    const { el, role } = await this.named(label)
    return this.pick(el, role, option, true)
  }

  /** The states a person can set: a page by its button, a password shown, a search typed. */
  setProperty(label: string, property: string, value: string) {
    return this.orBehaviors(
      () => this.setPropertyByAria(label, property, value),
      () => this.behaviors.setState(label, camel(property), parseArg(value)),
    )
  }

  private async setPropertyByAria(label: string, property: string, value: string) {
    const key = property.trim().toLowerCase()
    const { el, role } = await this.named(label)
    if (key === "page" && role === "navigation") {
      const button = el.getByRole("button", exact(value))
      if (!(await button.count())) throw new Error(`real browser: page ${value} has no button on screen to press.`)
      return this.click(button)
    }
    if (key === "layout" && role === "separator") return this.slide(el, Number(value.split(",")[0]))
    if (key === "query" && (await isInput(el))) return el.fill(value)
    if (key === "visible") {
      const toggle = this.page.getByRole("button", { name: /^(show|hide) password$/i }).filter({ visible: true })
      const shown = (await el.getAttribute("type")) === "text"
      if (shown !== (value === "true")) await this.click(toggle.first())
      return
    }
    throw new NotInRealMode(`set the ${property} of ${label}`)
  }

  async clear(label: string) {
    const { el } = await this.named(label)
    if (await isInput(el)) return el.fill("")
    await el.click()
    await this.page.keyboard.press("ControlOrMeta+A")
    await this.page.keyboard.press("Backspace")
  }

  async insert(label: string, value: string) {
    const { el } = await this.named(label)
    await el.click()
    await this.page.keyboard.press("End")
    await this.page.keyboard.type(value)
  }

  /** Clicks the button that opens the file chooser and picks a small file. */
  async attach(label: string, fileName: string) {
    // By its button, "Attach receipt", or by the name of the field's file list, "Receipt": the
    // button nearest to that list then, as a person sees it beside the files.
    const button = await this.find(label, this.button).catch(async (missing) => {
      // An empty file list takes no room on screen, so it may not be visible yet.
      const area = this.page.locator(`[aria-label="${label.replace(/"/g, '\\"')}"]`)
      if ((await area.count()) !== 1) throw missing
      const id = await area.evaluate((el) => {
        for (let at = el.parentElement; at; at = at.parentElement) {
          const near = at.querySelector("button")
          if (near) return near.setAttribute("data-plainsteps-attach", ""), true
        }
        return false
      })
      if (!id) throw missing
      return this.page.locator("[data-plainsteps-attach]").first()
    })
    const chooser = this.page.waitForEvent("filechooser", { timeout: this.timeout })
    await button.click()
    await (await chooser).setFiles({
      name: fileName,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(`plainsteps test file: ${fileName}`),
    })
    await this.settle()
  }

  async detach(_label: string, fileName: string) {
    const remove = this.page.getByRole("button", { name: new RegExp(`remove.*${escape(fileName)}`, "i") })
    await this.click(remove.filter({ visible: true }).first())
  }

  // ── Toggles and items ─────────────────────────────────────────────────────

  async setChecked(label: string, checked: boolean) {
    const toggle = await this.find(label, this.toggle)
    if ((await toggle.isChecked()) !== checked) await this.click(toggle)
    await expect(toggle).toBeChecked({ checked, timeout: this.timeout })
  }

  async checkItem(container: string, item: string, checked: boolean) {
    const { el, role } = await this.named(container)
    if (role === "listbox") {
      const option = el.getByRole("option", exact(item))
      if (((await option.getAttribute("aria-selected")) === "true") !== checked)
        await option.click({ modifiers: ["ControlOrMeta"] })
      return
    }
    const box = el.getByRole("checkbox", exact(item)).or(el.getByRole("switch", exact(item)))
    if ((await box.isChecked()) !== checked) await this.click(box)
  }

  /** Every box ticked one by one, Cmd+A in a list, every branch opened with the arrow keys. */
  async all(label: string, verb: AllVerb) {
    const { el, role } = await this.named(label)
    if (role === "listbox" && verb === "check") {
      await el.getByRole("option").first().focus()
      await this.page.keyboard.press("ControlOrMeta+A")
      return this.settle()
    }
    if (verb === "check" || verb === "uncheck") {
      for (const box of await el.getByRole("checkbox").or(el.getByRole("switch")).all()) {
        if ((await box.isChecked()) !== (verb === "check")) await box.click()
      }
      return this.settle()
    }
    const want = verb === "expand"
    for (let round = 0; round < 50; round++) {
      const branch = el.locator(`[role="treeitem"][aria-expanded="${!want}"], [role="row"][aria-expanded="${!want}"]`).filter({ visible: true })
      if (!(await branch.count())) return
      await branch.first().focus()
      await this.page.keyboard.press(want ? "ArrowRight" : "ArrowLeft")
      await this.settle()
    }
  }

  /** Expands or collapses a tree's branch with the arrow keys. */
  async expandItem(container: string, item: string, expanded: boolean) {
    const { el } = await this.named(container)
    const branch = el.getByRole("treeitem", exact(item)).or(el.getByRole("row", { name: new RegExp(`^${escape(item)}\\b`) }))
    if (((await branch.first().getAttribute("aria-expanded")) === "true") === expanded) return
    await branch.first().focus()
    await this.page.keyboard.press(expanded ? "ArrowRight" : "ArrowLeft")
    await this.settle()
  }

  // ── Buttons, places, motion ───────────────────────────────────────────────

  async press(name: string) {
    await this.click(await this.find(name, this.button))
  }

  /** A row's own button, or that item in the row's menu, or in a menu named like the row. */
  async pressOn(rowName: string, buttonName: string) {
    const trigger = this.page
      .getByRole("button", exact(rowName))
      .or(this.page.getByRole("menuitem", exact(rowName)))
      .filter({ visible: true })
    if ((await trigger.count()) === 1 && (await trigger.getAttribute("aria-haspopup"))) {
      await this.click(trigger)
      return this.click(this.page.getByRole("menuitem", exact(buttonName)).filter({ visible: true }).first())
    }
    const row = (await this.find(rowName, (name, scope) => this.row(name, scope).first())).first()
    const direct = row.getByRole("button", { name: buttonName })
    if (await direct.count()) return this.click(direct.first())
    await this.click(row.locator("[aria-haspopup]").first())
    await this.click(this.page.getByRole("menuitem", { name: buttonName }).filter({ visible: true }).first())
  }

  /** Opens a tab or a section, or what a button or link opens (a dialog, a menu, a card). */
  async open(path: string) {
    try {
      let scope: Scope = this.page
      for (const place of path.split(">").map((part) => part.trim())) scope = await this.reveal(place, path, scope)
    } catch (notAPlace) {
      const { el: trigger } = await this.named(path, (name, scope) => this.button(name, scope).or(scope.getByRole("textbox", exact(name))))
      if ((await roleOf(trigger)) === "link") {
        await trigger.hover()
        await this.settle()
        return
      }
      if ((await roleOf(trigger)) === "textbox") {
        await trigger.click()
        return this.page.keyboard.type("@")
      }
      await this.click(trigger)
    }
  }

  /** Closes a section by its trigger, and anything else the way a person does: Escape. */
  async close(path: string) {
    const name = splitPath(path).target
    const section = this.page.locator('[aria-expanded="true"]:not([aria-haspopup])').filter({ hasText: name, visible: true })
    for (const candidate of await section.all()) {
      if ((await text(candidate)) === name) return this.click(candidate)
    }
    await this.page.keyboard.press("Escape")
    await this.page.mouse.move(0, 0)
    await this.settle()
  }

  /** Next, previous, first and last by their buttons; increase and decrease like a keyboard user. */
  move(label: string, verb: MoveVerb) {
    return this.orBehaviors(
      () => this.moveByAria(label, verb),
      async () => {
        const component = await this.bridge.component(label)
        const action = this.bridge.intentAction(component, verb)
        if (!action) throw new NotInRealMode(`${verb} ${label}`)
        return this.behaviors.perform(label, action, [])
      },
    )
  }

  private async moveByAria(label: string, verb: MoveVerb) {
    const { el, role } = await this.named(label)
    if (verb === "increment" || verb === "decrement") {
      if (role === "slider" || role === "spinbutton" || role === "textbox") {
        await el.focus()
        await el.press(verb === "increment" ? "ArrowUp" : "ArrowDown")
        return this.settle()
      }
    }
    const words: Record<MoveVerb, RegExp> = {
      next: /^next\b/i, previous: /^prev(ious)?\b/i, first: /^first\b/i, last: /^last\b/i,
      increment: /^increase\b|^increment\b/i, decrement: /^decrease\b|^decrement\b/i, play: /^(play|start)\b/i, pause: /^(pause|stop)\b/i,
    }
    const inside = el.getByRole("button", { name: words[verb] })
    if (await inside.count()) return this.click(inside.first())
    // Pagination: first and last are the numbered buttons at each end.
    if ((verb === "first" || verb === "last") && role === "navigation") {
      const numbered = el.getByRole("button", { name: /^\d+$/ })
      return this.click(verb === "first" ? numbered.first() : numbered.last())
    }
    // Controls beside the component, like a calendar's "Next month" or a number's "Increase".
    const around = el.locator("xpath=..").getByRole("button", { name: words[verb] })
    if (await around.count()) return this.click(around.first())
    const page = this.page.getByRole("button", { name: words[verb] }).filter({ visible: true })
    if ((await page.count()) === 1) return this.click(page)
    throw new NotInRealMode(`${verb} ${label}`)
  }

  /** Moves an item the way a person does it, through the parts of the component that holds it. */
  async moveTo(container: string, item: string, place: string) {
    if (!(await this.behaviors.available())) throw new NotInRealMode(`move ${item} to ${place} in ${container}`)
    const component = await this.bridge.component(container)
    const action = this.bridge.intentAction(component, "moveTo")
    if (!action) throw new Error(`real browser: "${container}" declares no move action.`)
    return this.behaviors.perform(container, action, [item, place])
  }

  /** Any action, made by hand through the component's parts. */
  async call(label: string, action: string, args: unknown[]): Promise<void> {
    if (!(await this.behaviors.available())) throw new NotInRealMode(`call ${action} on ${label}`)
    return this.behaviors.perform(label, action, args)
  }

  // ── Checks ────────────────────────────────────────────────────────────────

  /** A field's value, a slider's, the checked radio, the selected options; or the row it names. */
  async expectValue(label: string, value: string) {
    let target: { el: Locator; role: string }
    if (!label.includes(">")) {
      // A row of a list isn't a component. When that's what is on screen, check its text right away
      // instead of waiting for a component by that name.
      const component = this.any(label, this.page).filter({ visible: true })
      const row = this.row(label, this.page).filter({ visible: true })
      await component.or(row).first().waitFor({ state: "visible", timeout: 1_000 }).catch(() => {})
      if (!(await component.count()) && (await row.count()) === 1)
        return expect(row).toContainText(value, { timeout: this.timeout })
    }
    try {
      target = await this.named(label)
    } catch (missing) {
      // Not a component: the bridge then checks the row's text, so do the same.
      const row = (await this.find(label, (name, scope) => this.row(name, scope).first())).first()
      return expect(row).toContainText(value, { timeout: this.timeout })
    }
    const { el, role } = target
    await expect
      .poll(async () => matches(await this.valueOf(el, role), value), {
        message: `real browser: the value of "${label}"`,
        timeout: this.timeout,
      })
      .toBe(true)
      .catch(async () => {
        throw new Error(`real browser: "${label}" (${role}) is "${await this.valueOf(el, role)}", not "${value}".`)
      })
  }

  async expectEmpty(label: string, empty: boolean) {
    const { el, role } = await this.named(label)
    await expect
      .poll(async () => (await this.valueOf(el, role)).trim() === "", { timeout: this.timeout })
      .toBe(empty)
      .catch(async () => {
        throw new Error(`real browser: "${label}" is ${empty ? `"${await this.valueOf(el, role)}"` : "empty"}.`)
      })
  }

  async expectHas(label: string, value: string, has: boolean) {
    const { el, role } = await this.named(label)
    await expect
      .poll(async () => {
        if (["listbox", "group", "radiogroup", "tablist", "tree"].includes(role)) {
          return (await this.valueOf(el, role)).split(", ").some((v) => same(v, value))
        }
        // An area of the page, like a board's column, holds only what is inside it.
        if (["region", "list", "navigation"].includes(role)) return ((await el.textContent()) ?? "").includes(value)
        // Tokens, files and tags are text the component shows, inside it or in a list beside it.
        if (((await el.textContent()) ?? "").includes(value)) return true
        return (await this.page.getByRole("listitem").filter({ hasText: value, visible: true }).count()) > 0
      }, { timeout: this.timeout })
      .toBe(has)
      .catch(async () => {
        throw new Error(`real browser: "${label}" ${has ? "lacks" : "still has"} "${value}".`)
      })
  }

  async expectChecked(label: string, checked: boolean) {
    const toggle = await this.find(label, this.toggle)
    await expect(toggle).toBeChecked({ checked, timeout: this.timeout })
  }

  async expectPressed(label: string, pressed: boolean) {
    const button = await this.find(label, (name, scope) => scope.getByRole("button", exact(name)))
    await expect(button).toHaveAttribute("aria-pressed", String(pressed), { timeout: this.timeout })
  }

  /** A dialog or popup named so is on screen; or the trigger or section named so is expanded. */
  async expectOpen(path: string, open: boolean) {
    const name = splitPath(path).target
    await expect
      .poll(async () => {
        const popup = this.page
          .getByRole("dialog", exact(name))
          .or(this.page.getByRole("alertdialog", exact(name)))
          .or(this.page.getByRole("tooltip", exact(name)))
          .or(this.page.getByRole("menu", exact(name)))
          .filter({ visible: true })
        if (await popup.count()) return true
        const trigger = this.page
          .locator("[aria-expanded]")
          .filter({ visible: true })
          .filter({ has: this.page.getByText(name, { exact: true }) })
          .or(this.page.getByRole("button", exact(name)).or(this.page.getByRole("link", exact(name))).or(this.page.getByRole("textbox", exact(name))))
          .filter({ visible: true })
        // A modal dialog hides the rest of the page from the accessibility tree, its trigger too:
        // a person still calls the dialog by the button that opened it.
        const hidden = this.page.getByRole("button", { ...exact(name), includeHidden: true }).filter({ visible: true })
        for (const t of [...(await trigger.all()), ...(await hidden.all())]) {
          if ((await t.getAttribute("aria-expanded")) === "true") return true
          const controls = await t.getAttribute("aria-controls")
          if (controls && (await this.page.locator(`[id="${controls}"]`).filter({ visible: true }).count())) return true
          // A hover card's trigger has no aria-expanded; UI SDK marks it data-open while it shows.
          if ((await t.getAttribute("aria-haspopup")) === null && (await t.getAttribute("data-open")) !== null) return true
        }
        return false
      }, { timeout: this.timeout })
      .toBe(open)
      .catch(() => {
        throw new Error(`real browser: "${path}" is ${open ? "closed" : "open"}.`)
      })
  }

  async expectExpanded(container: string, item: string, expanded: boolean) {
    const { el } = await this.named(container)
    const branch = el.getByRole("treeitem", exact(item)).or(el.getByRole("row", { name: new RegExp(`^${escape(item)}\\b`) }))
    await expect(branch.first()).toHaveAttribute("aria-expanded", String(expanded), { timeout: this.timeout })
  }

  /** The states a person can read: a value, its bounds, a page, whether a password shows. */
  expectProperty(label: string, property: string, value: string) {
    return this.orBehaviors(
      () => this.expectPropertyByAria(label, property, value),
      // No ARIA attribute says it, like a counter's count: read what the component reports.
      () => this.bridge.expectProperty(label, property, value),
    )
  }

  private async expectPropertyByAria(label: string, property: string, value: string) {
    const key = property.trim().toLowerCase()
    const { el, role } = await this.named(label)
    const attribute: Record<string, string> = { value: "aria-valuenow", min: "aria-valuemin", max: "aria-valuemax" }
    if (attribute[key] && ["meter", "progressbar", "slider"].includes(role))
      return expect(el).toHaveAttribute(attribute[key], value, { timeout: this.timeout })
    if (key === "layout" && role === "separator")
      return expect(el).toHaveAttribute("aria-valuenow", value.split(",")[0].trim(), { timeout: this.timeout })
    if (key === "page" && role === "navigation")
      return expect(el.locator('[aria-current="page"]')).toHaveText(value, { timeout: this.timeout })
    if (key === "page" && role === "region")
      return expect(el.getByRole("group").filter({ visible: true }).first()).toHaveAccessibleName(new RegExp(`^${value} of`), { timeout: this.timeout })
    if (key === "query" && (await isInput(el))) return expect(el).toHaveValue(value, { timeout: this.timeout })
    if (key === "value")
      return expect.poll(async () => matches(await this.valueOf(el, role), value), { timeout: this.timeout }).toBe(true)
    if (key === "visible" && (await isInput(el)))
      return expect(el).toHaveAttribute("type", value === "true" ? "text" : "password", { timeout: this.timeout })
    throw new NotInRealMode(`the ${property} of ${label}`)
  }

  async expectDisabled(label: string, disabled: boolean) {
    const target = await this.find(label, this.any)
    await (disabled
      ? expect(target).toBeDisabled({ timeout: this.timeout })
      : expect(target).toBeEnabled({ timeout: this.timeout }))
  }

  expectPattern(label: string, pattern: string) {
    return this.behaviors.expectPattern(label, pattern)
  }

  async see(value: string, visible: boolean) {
    const locator = seen(this.page, value)
    await (visible
      ? expect(locator).toBeVisible({ timeout: this.timeout })
      : expect(locator).toBeHidden({ timeout: this.timeout }))
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

type Role = Parameters<Page["getByRole"]>[0]

const ANY_ROLES: Role[] = [
  "textbox", "searchbox", "spinbutton", "combobox", "slider", "radiogroup", "listbox", "tablist",
  "tree", "treegrid", "grid", "group", "meter", "progressbar", "navigation", "region", "toolbar",
  "checkbox", "switch", "radio", "button", "tab", "menuitem", "link", "menubar", "separator",
]

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const norm = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim()
const same = (a: string, b: string) => norm(a) === norm(b)

/** A value matches like the bridge's: regardless of case and accents, a list in any order, a date in any format. */
const matches = (actual: string, expected: string) => {
  const list = (s: string) => s.split(",").map(norm).filter(Boolean).sort().join(",")
  if (norm(actual) === norm(expected) || list(actual) === list(expected) || norm(actual).startsWith(`${norm(expected)} `)) return true
  const day = (s: string) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(s.trim())) return s.trim()
    if (!/\d{4}/.test(s)) return null
    const parsed = new Date(s.replace(/^[A-Za-z]+, /, ""))
    return Number.isNaN(parsed.getTime()) ? null : toIso(parsed)
  }
  return day(actual) !== null && day(actual) === day(expected)
}

const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

/** "2026-10-20" → "October 20, 2026", the end of a calendar cell's name. */
const isoDate = (value: string) => {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

/** Segments named year, month, day, hour, minute and AM/PM, typed one by one like a person. */
const typeSegments = async (group: Locator, value: string) => {
  const date = value.match(/(\d{4})-(\d{2})-(\d{2})/)
  const time = value.match(/(\d{1,2}):(\d{2})/)
  const hour = time ? Number(time[1]) : 0
  const twelve = (await group.getByRole("spinbutton", { name: /am\/pm/i }).count()) > 0
  const pieces: Record<string, string> = {}
  if (date) Object.assign(pieces, { year: date[1], month: date[2], day: date[3] })
  if (time)
    Object.assign(pieces, {
      hour: String(twelve ? hour % 12 || 12 : hour).padStart(2, "0"),
      minute: time[2],
      "am/pm": hour < 12 ? "A" : "P",
    })
  for (const spin of await group.getByRole("spinbutton").all()) {
    const piece = pieces[(await accessibleName(spin)).toLowerCase()]
    if (piece === undefined) continue
    await spin.focus()
    await spin.pressSequentially(piece)
  }
}

/** Reads a date or time back from its segments, as "2026-12-01" or "14:15". */
const segmentsValue = async (group: Locator) => {
  const parts: Record<string, string> = {}
  for (const spin of await group.getByRole("spinbutton").all())
    parts[(await accessibleName(spin)).toLowerCase()] =
      (await spin.getAttribute("aria-valuenow")) ??
      ((await spin.getAttribute("aria-valuetext"))?.match(/^(\d+|am|pm)$/i)?.[0] ?? "")
  const pad = (n: string) => n.padStart(2, "0")
  if (parts.year) return `${parts.year}-${pad(parts.month ?? "")}-${pad(parts.day ?? "")}`
  if (parts.hour !== undefined) {
    let hour = Number(parts.hour)
    const half = parts["am/pm"]
    if (half !== undefined) hour = (hour % 12) + (/^(p|1)/i.test(half) ? 12 : 0)
    return `${pad(String(hour))}:${pad(parts.minute ?? "")}`
  }
  return Object.values(parts).join(" ")
}


const isInput = (el: Locator) => el.evaluate((node) => node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)

/** The accessible names of these elements, as a person's screen reader says them. */
const names = async (items: Locator) => {
  const all: string[] = []
  for (const item of await items.all()) all.push(await accessibleName(item))
  return all.join(", ")
}

const accessibleName = async (el: Locator) => {
  const line = (await el.ariaSnapshot()).split("\n")[0]
  return line.match(/^- [\w-]+ "((?:[^"\\]|\\.)*)"/)?.[1] ?? ((await el.textContent()) ?? "").trim()
}

/** A slider's value: aria-valuenow on a custom one, the input's value on a native range. */
const sliderValue = async (el: Locator) =>
  Number((await el.getAttribute("aria-valuenow")) ?? (await el.inputValue()))

/** The element's ARIA role: its role attribute, or the one its tag implies. */
const roleOf = (el: Locator) =>
  el.evaluate((node) => {
    const role = node.getAttribute("role")
    if (role) return role
    const tag = node.tagName.toLowerCase()
    if (tag === "input") {
      const type = (node as HTMLInputElement).type
      return type === "range" ? "slider" : type === "number" ? "spinbutton" : type === "checkbox" ? "checkbox" : type === "radio" ? "radio" : "textbox"
    }
    const implied: Record<string, string> = {
      textarea: "textbox", button: "button", a: "link", nav: "navigation", section: "region", select: "combobox",
      meter: "meter", progress: "progressbar", fieldset: "group", ul: "list", li: "listitem",
    }
    return implied[tag] ?? ((node as HTMLElement).isContentEditable ? "textbox" : tag)
  })
