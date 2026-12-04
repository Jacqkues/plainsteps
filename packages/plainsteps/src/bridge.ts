import { expect, type Page } from "@playwright/test"
import { Behaviors } from "./behaviors.js"
import { AGENT_GLOBAL } from "./constants.js"
import { camel, formatValue, named, parseArg, place, seen, settle, splitPath, type AllVerb, type Driver, type MoveVerb } from "./driver.js"

type Step = { ref: string; action: string; args?: unknown[] }
type Item = { value: string; label: string }
type Component = {
  ref: string
  component: string
  label?: string
  section?: string
  row?: string
  actions?: string[]
  items?: Item[]
  closed?: string[]
  buttons?: string[]
  disabled?: boolean
  offPage?: boolean
  [key: string]: unknown
}

/**
 * What a step means, as the actions a component may declare for it, most usual first. UI SDK's own
 * components say setValue and increment; one an app builds with definePrimitive names its own
 * actions in its `agent` key, like pick or add. The step takes the first the component declares.
 */
const INTENTS: Record<string, string[]> = {
  increment: ["increment", "increase", "add", "stepUp", "next"],
  decrement: ["decrement", "decrease", "remove", "stepDown", "previous"],
  next: ["next", "goToNext", "increment"],
  moveTo: ["moveCard", "moveItem", "moveTo", "move"],
  previous: ["previous", "goToPrevious", "decrement"],
}
/** Actions that never set a component's value, so they don't count when looking for the one that does. */
const NOT_A_VALUE = new Set(["press", "setOpen", "open", "close", "toggle", "clear", "setQuery", "expect", "setHighlighted"])

/** A two-panel split, read as its first panel's share and set from it. */
function splitOf(component: Component) {
  const layout = component.layout
  if (!Array.isArray(layout) || layout.length !== 2 || !component.actions?.includes("setLayout")) return null
  const total = layout[0] + layout[1]
  return { value: layout[0] as number, set: (first: number) => [first, total - first] }
}

const normalize = (text: unknown) =>
  String(text).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim()

const same = (a: unknown, b: unknown) => normalize(a) === normalize(b)

/** Drives the page through the UI SDK agent bridge: components by name, no selectors, no clicks. */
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
    // An app that loads its data before it renders, like a router's loader, has no components
    // yet: let its requests end, then wait for the first component, as a person waits for the page.
    await this.page.waitForLoadState("networkidle").catch(() => {})
    await this.page
      .waitForFunction((name) => (window as any)[name].snapshot().length > 0, AGENT_GLOBAL, { timeout: this.timeout })
      .catch(() => {})
  }

  // ── Talking to the bridge ─────────────────────────────────────────────────

  private async act(steps: Step[]) {
    // Learn the names on screen before they change: a dialog's trigger is its name until it opens.
    await this.components()
    const result = await this.page.evaluate(
      async ({ name, steps }) => {
        const { ok, error } = await (window as any)[name].act({ steps })
        return { ok, message: error?.message as string | undefined }
      },
      { name: AGENT_GLOBAL, steps },
    )
    if (!result.ok) throw new Error(`agent bridge: ${result.message ?? "step failed"}`)
    // The bridge returns once the state changed, while the old panel may still be on screen.
    await settle(this.page)
  }

  private one(ref: string, action: string, ...args: unknown[]) {
    return this.act([args.length ? { ref, action, args } : { ref, action }])
  }

  /** The page's components, including what sits behind closed tabs and sections. */
  /**
   * Every name each component has had in this scenario. A dialog is labelled by its trigger while
   * closed and by its title while open, and a person calls it by either, in any state.
   */
  private names = new Map<string, string | null>()

  private async components(closed = false): Promise<Component[]> {
    const found = await this.fetchComponents(closed)
    for (const c of found) {
      if (!c.label || !c.ref || c.offPage || c.component === "closed") continue
      const key = normalize(c.label)
      const known = this.names.get(key)
      // Two components that shared a name make it ambiguous: forget it rather than guess.
      this.names.set(key, known === undefined || known === c.ref ? c.ref : null)
    }
    return found
  }

  private async fetchComponents(closed: boolean): Promise<Component[]> {
    return this.page.evaluate(
      async ({ name, closed }) => {
        const agent = (window as any)[name]
        const open = agent.snapshot() as Component[]
        if (!closed) return open
        const behind = await agent.query({ closed: true })
        return Array.isArray(behind) ? [...open, ...behind] : open
      },
      { name: AGENT_GLOBAL, closed },
    )
  }

  /**
   * The one component a name points to, or null to let the bridge resolve the name itself.
   * Matches the label first, then the place written before it, like "Email > Weekly digest".
   */
  private async describe(path: string): Promise<Component | null> {
    const { places, target } = splitPath(path)
    for (const closed of [false, true]) {
      let found = (await this.components(closed)).filter(
        (c) => c.component !== "closed" && !c.offPage && c.label && same(c.label, target),
      )
      if (places.length)
        found = found.filter((c) => places.every((p) => normalize(c.section ?? "").includes(normalize(p))))
      const unique = [...new Map(found.map((c) => [c.ref, c])).values()]
      if (unique.length === 1) return unique[0]
      if (unique.length > 1) return null
    }
    // A name the component had earlier in the scenario, like a dialog's trigger once it is open.
    const ref = this.names.get(normalize(target))
    if (ref && !places.length) {
      const earlier = (await this.components()).find((c) => c.ref === ref && !c.offPage)
      if (earlier) return earlier
    }
    // No label fits: the bridge then takes the component's kind, such as "accordion" or "slider".
    const kind = (await this.components()).filter((c) => !c.offPage && same(c.component, target))
    return kind.length === 1 ? kind[0] : null
  }

  /**
   * The action a component declares for setting its value: setValue, or else its only action that
   * can, like a mood picker's pick. Null when it declares several and none is setValue.
   */
  valueAction(component: Component): string | null {
    const actions = component.actions ?? []
    if (actions.includes("setValue")) return "setValue"
    const setters = actions.filter((a) => !NOT_A_VALUE.has(a))
    return setters.length === 1 ? setters[0] : null
  }

  /** The action a component declares for a step's intent, like add for "I increase". */
  intentAction(component: Component, intent: string): string | null {
    const actions = component.actions ?? []
    return (INTENTS[intent] ?? [intent]).find((a) => actions.includes(a)) ?? null
  }

  /** Sets a value through the component's own action, with an item's value when it lists items. */
  private async setValue(label: string, value: string, typed = false) {
    const component = await this.describe(label)
    // Typing in a list's search box, like a command palette's, searches it: what a person types
    // there is the query, not a choice.
    if (typed && component && "query" in component && component.actions?.includes("setQuery"))
      return this.one(component.ref, "setQuery", value)
    // A split reads as its first panel's share, as its handle's aria-valuenow does.
    const split = component && splitOf(component)
    if (split) return this.one(component.ref, "setLayout", split.set(Number(value)))
    const action = component && this.valueAction(component)
    if (!component || action === "setValue" || !action) return this.one(label, "setValue", value)
    const items = await this.items(component)
    const item = items.find((i) => same(i.label, value) || same(i.value, value))
    return this.one(component.ref, action, item ? item.value : parseArg(value))
  }

  /** @internal The one component a name points to, for the real driver's behaviors. */
  async component(path: string) {
    return this.mustDescribe(path)
  }

  /** @internal A component's entry in a fresh snapshot, by ref. */
  async byRef(ref: string): Promise<Component | undefined> {
    return (await this.fetchComponents(false)).find((c) => c.ref === ref && !c.offPage)
  }

  /** @internal Runs one action through the bridge. */
  run(ref: string, action: string, args: unknown[]) {
    return this.one(ref, action, ...args)
  }

  private async mustDescribe(path: string) {
    const found = await this.describe(path)
    if (!found) throw new Error(`agent bridge: no single component named "${path}" on the page.`)
    return found
  }

  /** A component's choices, from its snapshot or, when they aren't listed there, from query. */
  private async items(component: Component): Promise<Item[]> {
    if (component.items?.length) return component.items
    return this.page.evaluate(
      async ({ name, ref }) => {
        const found = await (window as any)[name].query({ within: ref })
        return (Array.isArray(found) ? found[0]?.items : undefined) ?? []
      },
      { name: AGENT_GLOBAL, ref: component.ref },
    )
  }

  /** An item's value from its label or value, for actions that take values (close, expand…). */
  private async itemValue(component: Component, text: string) {
    const item = (await this.items(component)).find((i) => same(i.label, text) || same(i.value, text))
    return item?.value ?? text
  }

  /** The component that lists this item, such as the accordion holding a section. */
  private async holderOf(item: string): Promise<{ holder: Component; value: string } | null> {
    for (const c of await this.components()) {
      const match = c.items?.find((i) => same(i.label, item) || same(i.value, item))
      if (match) return { holder: c, value: match.value }
    }
    return null
  }

  /** Then steps retry until the page settles, like Playwright's web-first assertions. */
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

  // ── Values ────────────────────────────────────────────────────────────────

  type(label: string, text: string) {
    return this.setValue(label, text, true)
  }

  choose(label: string, option: string) {
    return this.setValue(label, option)
  }

  async chooseMany(label: string, options: string[]) {
    const component = await this.mustDescribe(label)
    const values = await Promise.all(options.map((o) => this.itemValue(component, o)))
    return this.one(component.ref, "setValue", values)
  }

  async chooseAlso(label: string, option: string) {
    const component = await this.mustDescribe(label)
    const current = Array.isArray(component.value) ? component.value : []
    return this.one(component.ref, "setValue", [...current, await this.itemValue(component, option)])
  }

  /** "I set the page of …", "the month of …", "the layout of …": the set action for that state. */
  async setProperty(label: string, property: string, value: string) {
    const key = camel(property)
    return this.one(label, `set${key[0].toUpperCase()}${key.slice(1)}`, parseArg(value))
  }

  clear(label: string) {
    return this.one(label, "clear")
  }

  insert(label: string, text: string) {
    return this.one(label, "insert", text)
  }

  /** Builds a small file in the page and adds it, like a drop. */
  async attach(label: string, fileName: string) {
    const ref = (await this.describe(label))?.ref ?? label
    const result = await this.page.evaluate(
      async ({ name, ref, fileName }) => {
        const file = new File([`plainsteps test file: ${fileName}`], fileName, { lastModified: 0 })
        const { ok, error } = await (window as any)[name].act({
          steps: [{ ref, action: "addFiles", args: [[file]] }],
        })
        return { ok, message: error?.message as string | undefined }
      },
      { name: AGENT_GLOBAL, ref, fileName },
    )
    if (!result.ok) throw new Error(`agent bridge: ${result.message}`)
  }

  async detach(label: string, fileName: string) {
    const component = await this.mustDescribe(label)
    return this.one(component.ref, "removeFile", await this.itemValue(component, fileName))
  }

  // ── Toggles and items ─────────────────────────────────────────────────────

  async setChecked(label: string, checked: boolean) {
    return this.one(label, "setChecked", checked)
  }

  /** Checks an item of a group or a tree: "I check "Olives" in "Toppings"". */
  async checkItem(container: string, item: string, checked: boolean) {
    const component = await this.mustDescribe(container)
    const value = await this.itemValue(component, item)
    const key = Array.isArray(component.checked) ? "checked" : "value"
    const current = (Array.isArray(component[key]) ? component[key] : []) as string[]
    const next = checked ? [...new Set([...current, value])] : current.filter((v) => v !== value)
    return this.one(component.ref, key === "checked" ? "setChecked" : "setValue", next)
  }

  /** "I check all in …", "I expand all in …": whichever of the component's actions does that. */
  async all(label: string, verb: AllVerb) {
    const component = await this.mustDescribe(label)
    const has = (action: string) => component.actions?.includes(action)
    const plan: Record<AllVerb, [string, unknown[]][]> = {
      check: [["setAll", [true]], ["selectAll", []]],
      uncheck: [["setAll", [false]], ["clear", []]],
      expand: [["expandAll", []], ["openAll", []]],
      collapse: [["collapseAll", []], ["closeAll", []]],
    }
    const pick = plan[verb].find(([action]) => has(action))
    if (!pick)
      throw new Error(`agent bridge: "${label}" can't ${verb} all. Its actions: ${component.actions?.join(", ")}.`)
    return this.one(component.ref, pick[0], ...pick[1])
  }

  async expandItem(container: string, item: string, expanded: boolean) {
    const component = await this.mustDescribe(container)
    return this.one(component.ref, expanded ? "expand" : "collapse", await this.itemValue(component, item))
  }

  // ── Buttons, places, motion ───────────────────────────────────────────────

  async press(name: string) {
    // A toggle has no button to press through the bridge: flip its pressed state instead.
    const component = await this.describe(name)
    if (component?.actions?.includes("setPressed")) return this.one(component.ref, "setPressed", !component.pressed)

    // A dialog's button by its text alone should resolve (rule 5 of the bridge's lookup), but
    // beta.20 to beta.24 then press `undefined`. Name the component holding the button instead.
    const holder = (await this.components()).find((c) => c.buttons?.some((b) => same(b, name)))
    if (holder) return this.one(holder.ref, "press", name)
    try {
      return await this.one(name, "press")
    } catch (error) {
      // A part that flips its component, like a password field's "Show password": the bridge
      // names the component and has nothing to press, so take the one toggle it declares.
      const ref = String((error as Error).message).match(/ (c\d+) has nothing to press/)?.[1]
      const owner = ref && (await this.byRef(ref))
      const toggles = owner ? (owner.actions ?? []).filter((a) => /^toggle[A-Z]/.test(a)) : []
      if (owner && toggles.length === 1) return this.one(owner.ref, toggles[0])
      throw error
    }
  }

  pressOn(row: string, button: string) {
    return this.one(row, "press", button)
  }

  open(path: string) {
    return this.one(path, "open")
  }

  /** Closes a dialog, popover or menu, or the section an accordion or menu holds. */
  async close(path: string) {
    const component = await this.describe(path)
    if (component?.actions?.includes("setOpen")) return this.one(component.ref, "setOpen", false)
    if (component?.actions?.includes("close")) return this.one(component.ref, "close")
    const holder = await this.holderOf(splitPath(path).target)
    if (holder?.holder.actions?.includes("close")) return this.one(holder.holder.ref, "close", holder.value)
    return this.one(path, "close")
  }

  async move(label: string, verb: MoveVerb) {
    const component = await this.describe(label)
    const action = component && this.intentAction(component, verb)
    if (!component || !action) return this.one(label, verb)
    return this.one(component.ref, action)
  }

  /** "I move "Fix login" to "Done" in "Sprint board"": the move action the component declares. */
  async moveTo(container: string, item: string, place: string) {
    const component = await this.mustDescribe(container)
    const action = this.intentAction(component, "moveTo")
    if (!action)
      throw new Error(`agent bridge: "${container}" declares no move action. Its actions: ${component.actions?.join(", ") || "none"}.`)
    return this.one(component.ref, action, item, place)
  }

  call(label: string, action: string, args: unknown[]) {
    return this.one(label, action, ...args)
  }

  // ── Checks ────────────────────────────────────────────────────────────────

  /**
   * The bridge's own expect first. When it refuses only because it compares an item's value with
   * its label (a closed combobox, a multiple listbox), compare again with the component's items.
   */
  expectValue(label: string, value: string) {
    return this.eventually(async () => {
      const split = await this.describe(label).then((c) => c && splitOf(c))
      if (split) {
        if (split.value !== Number(value)) throw new Error(`agent bridge: "${label}" is at ${split.value}, not ${value}.`)
        return
      }
      try {
        return await this.one(label, "expect", parseArg(value))
      } catch (error) {
        const component = await this.describe(label)
        if (!component || !("value" in component)) throw error
        if (await this.valueMatches(component, value)) return
        throw error
      }
    })
  }

  private async valueMatches(component: Component, expected: string) {
    const items = await this.items(component)
    const labelOf = (v: unknown) => items.find((i) => i.value === v)?.label ?? v
    const wanted = expected.split(",").map((part) => normalize(part)).filter(Boolean)
    // A combobox lists its items only while open, but its input shows the chosen label.
    if (!Array.isArray(component.value) && typeof component.query === "string" && same(component.query, expected))
      return true
    const actual = this.listOf(component, items)
    if (actual.length !== wanted.length) return false
    return actual.every((v) => wanted.includes(normalize(v)) || wanted.includes(normalize(labelOf(v))))
  }

  /** A component's value as a list. Values that aren't text, like files, read as their items' labels. */
  private listOf(component: Component, items: Item[]): unknown[] {
    const list = Array.isArray(component.value) ? component.value : [component.value]
    if (list.some((v) => v && typeof v === "object")) return items.map((i) => i.label)
    return list
  }

  /** "Website" is empty: no text, no choice, no file. A secret that was filled reads as filled. */
  expectEmpty(label: string, empty: boolean) {
    return this.eventually(async () => {
      const component = await this.mustDescribe(label)
      const value = component.value
      const isEmpty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)
      if (isEmpty !== empty)
        throw new Error(`agent bridge: "${label}" is ${isEmpty ? "empty" : `"${formatValue(value)}"`}.`)
    })
  }

  /** "I see "Billing" in …" for lists, tokens and tags: one value among several. */
  expectHas(label: string, value: string, has: boolean) {
    return this.eventually(async () => {
      const component = await this.describe(label)
      // A labelled part of the page, like a board's column, is no component: read its text.
      if (!component) {
        const area = place(this.page, label)
        if ((await area.count()) !== 1) throw new Error(`agent bridge: no single component or area named "${label}".`)
        if (((await area.textContent()) ?? "").includes(value) !== has)
          throw new Error(`agent bridge: "${label}" ${has ? "lacks" : "still has"} "${value}".`)
        return
      }
      const items = await this.items(component)
      const list = this.listOf(component, items)
      const found = list.some(
        (v) => same(v, value) || same(items.find((i) => i.value === v)?.label ?? "", value),
      )
      if (found !== has)
        throw new Error(
          `agent bridge: ${label} (${component.ref}) holds "${formatValue(list)}", ` +
            `${has ? "without" : "with"} "${value}".`,
        )
    })
  }

  expectChecked(label: string, checked: boolean) {
    return this.eventually(() => this.one(label, "expect", checked))
  }

  expectPressed(label: string, pressed: boolean) {
    return this.expectState(label, "pressed", pressed)
  }

  /** Open: a dialog, popover or menu that is open, or a section its accordion shows. */
  expectOpen(path: string, open: boolean) {
    return this.eventually(async () => {
      const component = await this.describe(path)
      if (component && typeof component.open === "boolean") {
        if (component.open !== open)
          throw new Error(`agent bridge: ${path} (${component.ref}) is ${component.open ? "open" : "closed"}.`)
        return
      }
      const holder = await this.holderOf(splitPath(path).target)
      if (!holder) throw new Error(`agent bridge: nothing named "${path}" can be open or closed.`)
      const shown = (Array.isArray(holder.holder.value) ? holder.holder.value : [holder.holder.value]).includes(
        holder.value,
      )
      if (shown !== open) throw new Error(`agent bridge: "${path}" is ${shown ? "open" : "closed"}.`)
    })
  }

  expectExpanded(container: string, item: string, expanded: boolean) {
    return this.eventually(async () => {
      const component = await this.mustDescribe(container)
      const value = await this.itemValue(component, item)
      const list = (component.expanded ?? []) as string[]
      if (list.includes(value) !== expanded)
        throw new Error(
          `agent bridge: in ${container}, "${item}" is ${expanded ? "collapsed" : "expanded"}. ` +
            `Expanded: ${formatValue(list) || "none"}.`,
        )
    })
  }

  /** "the page of "Pagination" is "3"": any state key the snapshot exposes. */
  expectProperty(label: string, property: string, value: string) {
    return this.expectState(label, camel(property), value)
  }

  private expectState(label: string, key: string, expected: unknown) {
    return this.eventually(async () => {
      const component = await this.mustDescribe(label)
      if (!(key in component))
        throw new Error(`agent bridge: ${label} (${component.ref}) exposes no "${key}".`)
      const actual = component[key]
      if (normalize(formatValue(actual)) !== normalize(formatValue(expected)))
        throw new Error(`agent bridge: the ${key} of ${label} (${component.ref}) is "${formatValue(actual)}", not "${formatValue(expected)}".`)
    })
  }

  expectDisabled(label: string, disabled: boolean) {
    return this.eventually(async () => {
      const component = await this.describe(label)
      // A part of a component, like a counter's "One more" button, is no component of its own.
      if (!component) {
        const part = named(this.page, label)
        if ((await part.count()) !== 1) throw new Error(`agent bridge: no single component or part named "${label}".`)
        if ((await part.isDisabled()) !== disabled)
          throw new Error(`agent bridge: "${label}" is ${disabled ? "enabled" : "disabled"}.`)
        return
      }
      if (Boolean(component.disabled) !== disabled)
        throw new Error(`agent bridge: "${label}" is ${component.disabled ? "disabled" : "enabled"}.`)
    })
  }

  expectPattern(label: string, pattern: string) {
    return new Behaviors(this.page, this).expectPattern(label, pattern)
  }

  async see(text: string, visible: boolean) {
    // Plain text is not a component, so both modes read it from the page.
    const locator = seen(this.page, text)
    await (visible
      ? expect(locator).toBeVisible({ timeout: this.timeout })
      : expect(locator).toBeHidden({ timeout: this.timeout }))
  }
}
