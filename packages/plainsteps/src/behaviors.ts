import type { Locator, Page } from "@playwright/test"
import type { BridgeDriver } from "./bridge.js"
import { AGENT_GLOBAL, ELEMENT_GLOBAL, PATTERN_GLOBAL } from "./constants.js"
import { formatValue, settle } from "./driver.js"

type State = Record<string, unknown>
type Gesture = { id: string; role: string; index: number; name: string; key?: string }

/** Roles a person activates with a click, as UI SDK's slots declare them with `press`. */
const PRESSABLE = [
  "button", "checkbox", "link", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "radio",
  "switch", "tab", "treeitem", "gridcell",
] as const
/** Roles a person moves with keys, as UI SDK's slots declare them with `keys`. */
const KEYED = ["slider", "spinbutton", "separator", "radio", "tab", "option", "treeitem", "gridcell"] as const
const KEYS = ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"]
/** What a snapshot entry says about a component rather than its state. */
const META = new Set([
  "ref", "component", "label", "row", "section", "actions", "items", "more", "text", "buttons", "closed",
  "note", "source", "confirm", "offPage", "pending", "error", "disabled",
])
const MAX_GESTURES = 40
// How long a gesture may take to show, for a component that waits for the app's data.
const SETTLE_AFTER_GESTURE_MS = 1000

/**
 * A component an app builds with definePrimitive has no ARIA pattern plainsteps knows, but it is
 * made of parts UI SDK's behaviors declare: buttons and radios a person presses, sliders and lists
 * a person moves with keys. In the real browser, plainsteps reaches the state a step asks for
 * through those parts, the way a person would, and reads each move's effect in the bridge's
 * snapshot. An action with no person-level step, like a board's moveCard, runs once through the
 * bridge to learn what it changes; plainsteps puts that back and then makes the same change by hand.
 */
/** What plainsteps learned about a component's parts: where each gesture led from each state. */
type Memory = {
  moves: Map<string, Map<string, string>> // state → gesture → state
  offered: Map<string, Gesture[]> // state → what a person could do there
  states: Map<string, State> // what each state key stands for
  gain: Map<string, number> // gesture → how much nearer its last use got
  step: Map<string, number> // gesture → how it last changed a number, like +1 for "One more"
}

export class Behaviors {
  /** By component and by the state keys a search looks at, until the next page load. */
  private memory = new Map<string, Memory>()

  /** Forgets what it learned, when the page changes. */
  forget() {
    this.memory.clear()
  }

  private remember(ref: string, keys: string[]): Memory {
    const id = `${ref}|${keys.join(",")}`
    let memory = this.memory.get(id)
    if (!memory) this.memory.set(id, (memory = { moves: new Map(), offered: new Map(), states: new Map(), gain: new Map(), step: new Map() }))
    return memory
  }

  constructor(
    private page: Page,
    private bridge: BridgeDriver,
  ) {}

  /** Whether the app exposes the bridge and elementOf, with exposeAgent() from "plainsteps/expose". */
  available() {
    return this.page
      .evaluate((names) => names.every((n) => n in window), [AGENT_GLOBAL, ELEMENT_GLOBAL])
      .catch(() => false)
  }

  /** A component's element by its label, through the bridge and elementOf. */
  async element(label: string): Promise<Locator> {
    return this.root((await this.bridge.component(label)).ref)
  }

  /** Sets one state key, like a ticket counter's count, by pressing and moving its parts. */
  async setState(label: string, key: string, value: unknown) {
    const component = await this.bridge.component(label)
    await this.reach(component.ref, label, { [key]: value }, [formatValue(value)])
  }

  /** Makes by hand the change an action makes: learn it through the bridge, put it back, redo it. */
  async perform(label: string, action: string, args: unknown[]) {
    const component = await this.bridge.component(label)
    const before = await this.state(component.ref)
    await this.bridge.run(component.ref, action, args)
    const after = await this.state(component.ref)
    const changed = Object.keys({ ...before, ...after }).filter((k) => difference(before[k], after[k]) > 0)
    if (!changed.length) return
    const pick = (s: State) => Object.fromEntries(changed.map((k) => [k, s[k]]))
    const hints = args.flat().map((a) => formatValue(a))

    // Put it back: through the component's setters when it has them, or else by hand.
    const actions = component.actions ?? []
    const setters = changed.map((k) => `set${k[0].toUpperCase()}${k.slice(1)}`)
    if (setters.every((s) => actions.includes(s)))
      for (const [index, k] of changed.entries()) await this.bridge.run(component.ref, setters[index], [before[k]])
    else await this.reach(component.ref, label, pick(before), hints)

    await this.reach(component.ref, label, pick(after), hints, `${action}(${hints.join(", ")})`)
  }

  /**
   * Runs UI SDK's checkPattern on the component: its roles, states, names, one tab stop, and the
   * pattern's keys driven from the focused element. Both modes share it: it checks the page itself.
   */
  async expectPattern(label: string, pattern: string) {
    const component = await this.bridge.component(label)
    await this.root(component.ref)
    const problem = await this.page.evaluate(
      async ({ fn, ref, pattern }) => {
        const root = document.querySelector(`[data-plainsteps-ref="${ref}"]`)!
        try {
          await (window as any)[fn](root, pattern)
          return null
        } catch (error) {
          return error instanceof Error ? error.message : String(error)
        }
      },
      { fn: PATTERN_GLOBAL, ref: component.ref, pattern: pattern.trim().toLowerCase().replace(/\s+/g, "-") },
    )
    await settle(this.page)
    if (problem) throw new Error(`"${label}" doesn't follow the ${pattern} pattern:\n${problem}`)
  }

  // ── Reaching a state ──────────────────────────────────────────────────────

  /**
   * Presses and moves the component's parts until its state matches `target`: a breadth-first
   * search on the real page. It remembers where each gesture led from each state, follows known
   * moves to the goal once it has seen it, and otherwise tries the nearest gesture it hasn't
   * tried, preferring those named like the step's words ("Move Fix login right" for "Fix login").
   */
  private async reach(ref: string, label: string, target: State, hints: string[], what?: string) {
    const keyOf = (s: State) => JSON.stringify(Object.keys(target).map((k) => s[k]))
    // A gain is toward this target only; where gestures lead holds for any target.
    const { moves, offered, states, step } = this.remember(ref, Object.keys(target))
    const gain = new Map<string, number>()
    // For one number, like a count, a gesture that moved it the right way before goes first.
    const [only] = Object.keys(target)
    const numeric = Object.keys(target).length === 1 && !Number.isNaN(Number(target[only]))
    const way = (g: Gesture, now: State) => {
      const moved = step.get(g.id)
      if (!numeric || moved === undefined || typeof now[only] !== "number") return 0
      return Math.sign(moved) === Math.sign(Number(target[only]) - (now[only] as number)) ? -1.5 : 1.5
    }
    const matches = (g: Gesture) => !g.key && hints.some((h) => h && norm(g.name).includes(norm(h)))
    const cost = (g: Gesture, now: State) => {
      const kind = matches(g) ? 0 : g.key ? 4 : 2
      const last = gain.get(g.id)
      return kind + (last === undefined ? 0 : last > 0 ? -1 : last === 0 ? 0.5 : 1) + way(g, now)
    }
    let state = await this.state(ref)
    const tried: string[] = []

    for (let used = 0; ; used++) {
      const here = keyOf(state)
      const distance = distanceTo(state, target)
      if (distance === 0) return
      if (used >= MAX_GESTURES) break
      if (!moves.has(here)) moves.set(here, new Map())
      const gestures = await this.gestures(ref)
      offered.set(here, gestures)
      states.set(here, state)

      // The known paths from here, by their first gesture.
      const paths = this.paths(moves, here)
      const toGoal = [...paths].find(([s]) => s !== here && distanceTo(states.get(s) ?? {}, target) === 0)
      let next: Gesture | undefined
      if (toGoal) next = gestures.find((g) => g.id === toGoal[1].first)
      if (!next) {
        let best = Infinity
        for (const [s, { first, length }] of paths) {
          for (const g of offered.get(s) ?? []) {
            if (moves.get(s)?.has(g.id)) continue
            const total = length + cost(g, states.get(s) ?? state)
            if (total < best) {
              best = total
              next = s === here ? g : gestures.find((x) => x.id === first)
            }
          }
        }
      }
      if (!next) break

      await this.apply(ref, next)
      tried.push(next.key ? `${next.key} on "${next.name}"` : `"${next.name}"`)
      const before = state
      state = await this.stateAfter(ref, before)
      if (numeric && typeof before[only] === "number" && typeof state[only] === "number" && state[only] !== before[only])
        step.set(next.id, (state[only] as number) - (before[only] as number))
      if (process.env.PLAINSTEPS_DEBUG) console.log(`[reach] ${here} --${next.id}--> ${keyOf(state)} (cost ${cost(next, state)})`)
      moves.get(here)!.set(next.id, keyOf(state))
      if (!states.has(keyOf(state))) states.set(keyOf(state), state)
      gain.set(next.id, distance - distanceTo(state, target))
    }
    const now = Object.fromEntries(Object.keys(target).map((k) => [k, state[k]]))
    throw new Error(
      `real browser: no way through the parts of "${label}" to ${what ?? JSON.stringify(target)}: ` +
        `it is ${JSON.stringify(now)}, wanted ${JSON.stringify(target)}. ` +
        `Tried ${tried.length ? tried.slice(-8).join(", ") : "nothing: no part to press or move"}.`,
    )
  }

  /** Every state known moves lead to from `from`, with the first gesture of the shortest path. */
  private paths(moves: Map<string, Map<string, string>>, from: string) {
    const found = new Map<string, { first: string; length: number }>([[from, { first: "", length: 0 }]])
    const queue = [from]
    while (queue.length) {
      const at = queue.shift()!
      const { first, length } = found.get(at)!
      for (const [gesture, to] of moves.get(at) ?? []) {
        if (found.has(to)) continue
        found.set(to, { first: at === from ? gesture : first, length: length + 1 })
        queue.push(to)
      }
    }
    return found
  }

  // ── The component on the page ─────────────────────────────────────────────

  /** The component's state as the bridge reports it: its snapshot entry without what describes it. */
  private async state(ref: string): Promise<State> {
    const entry = await this.bridge.byRef(ref)
    if (!entry) throw new Error(`real browser: component ${ref} left the page.`)
    return Object.fromEntries(Object.entries(entry).filter(([k]) => !META.has(k)))
  }

  /** The component's element, from UI SDK's elementOf, marked so a locator finds it. */
  private async root(ref: string): Promise<Locator> {
    const found = await this.page.evaluate(
      ({ fn, ref }) => {
        try {
          const el = (window as any)[fn](ref) as HTMLElement | undefined
          el?.setAttribute("data-plainsteps-ref", ref)
          return !!el
        } catch {
          return false
        }
      },
      { fn: ELEMENT_GLOBAL, ref },
    )
    if (!found) throw new Error(`real browser: UI SDK has no element for component ${ref}.`)
    return this.page.locator(`[data-plainsteps-ref="${ref}"]`)
  }

  /** What a person can do to the component now: press an enabled part, or press a key on one. */
  private async gestures(ref: string): Promise<Gesture[]> {
    const root = await this.root(ref)
    const out: Gesture[] = []
    const add = async (role: string, el: Locator, index: number, keys: boolean) => {
      if (!(await el.isVisible()) || !(await el.isEnabled().catch(() => true))) return
      const name = await nameOf(el)
      if (!keys) out.push({ id: `${role}:${name}`, role, index, name })
      else for (const key of KEYS) out.push({ id: `${role}:${name}:${key}`, role, index, name, key })
    }
    const rootRole = await root.getAttribute("role")
    if (rootRole && (PRESSABLE as readonly string[]).includes(rootRole)) await add(rootRole, root, -1, false)
    if (rootRole && (KEYED as readonly string[]).includes(rootRole)) await add(rootRole, root, -1, true)
    for (const role of PRESSABLE)
      for (const [index, el] of (await root.getByRole(role).all()).entries()) await add(role, el, index, false)
    for (const role of KEYED)
      for (const [index, el] of (await root.getByRole(role).all()).entries())
        // A roving group takes keys on its one tab stop.
        if ((await el.getAttribute("tabindex")) !== "-1") await add(role, el, index, true)
    return out
  }

  /**
   * The state once a gesture has had its effect. A controlled component may only change when the
   * app's request answers, like a page of results: wait for that a little, as a person would.
   */
  private async stateAfter(ref: string, before: State) {
    const deadline = Date.now() + SETTLE_AFTER_GESTURE_MS
    let state = await this.state(ref)
    while (JSON.stringify(state) === JSON.stringify(before) && Date.now() < deadline) {
      await this.page.waitForTimeout(50)
      state = await this.state(ref)
    }
    return state
  }

  private async apply(ref: string, gesture: Gesture) {
    const root = await this.root(ref)
    const el = gesture.index < 0 ? root : root.getByRole(gesture.role as any).nth(gesture.index)
    if (gesture.key) await el.press(gesture.key)
    else await el.click()
    await settle(this.page)
  }
}

const norm = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim()

const nameOf = (el: Locator) =>
  el.evaluate((node) => {
    const labelled = node.getAttribute("aria-labelledby")
    const byId = labelled
      ?.split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
    return (node.getAttribute("aria-label") ?? byId ?? node.textContent ?? "").trim()
  })

/** How far a state is from a target: numbers by their difference, anything else by what differs. */
function distanceTo(state: State, target: State) {
  return Object.entries(target).reduce((sum, [k, want]) => sum + difference(state[k], want), 0)
}

function difference(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b)
  if (typeof a === "number" && typeof b === "string" && b.trim() !== "" && !Number.isNaN(Number(b)))
    return Math.abs(a - Number(b))
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    return [...keys].reduce((sum, k) => sum + difference((a as State)[k], (b as State)[k]), 0)
  }
  return JSON.stringify(a) === JSON.stringify(b) || norm(formatValue(a)) === norm(formatValue(b)) ? 0 : 1
}
