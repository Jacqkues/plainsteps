import type { Page } from "@playwright/test"
import { test as base } from "playwright-bdd"
import { BridgeDriver } from "./bridge.js"
import { parseArg, type AllVerb, type Driver, type Mode, type MoveVerb } from "./driver.js"
import { RealDriver } from "./real.js"
import { AGENT_GLOBAL, TRACE_GLOBAL } from "./constants.js"
import { ACTIONS, conformance, type Model, type Observation } from "./model.js"
import { loadAdapter, newMarker, ScenarioData, tableRows, type DataAdapter, type Row } from "./data.js"

export { BridgeDriver } from "./bridge.js"
export { RealDriver } from "./real.js"
export { AGENT_GLOBAL, TRACE_GLOBAL } from "./constants.js"
export { conformance, simulate, whenStep, type Model, type Observation, type SimulatedStep } from "./model.js"
export { NotInRealMode, type AllVerb, type Driver, type Mode, type MoveVerb } from "./driver.js"
export { defineData, ScenarioData, type DataAdapter, type DataContext, type Row } from "./data.js"

export type PlainstepsFixtures = {
  /** `bridge` (default) drives the UI SDK agent bridge, `real` drives the browser like a person. */
  plainstepsMode: Mode
  /** How long a Then step waits for the page to settle, in milliseconds. */
  plainstepsTimeout: number
  plainsteps: Driver
  /**
   * TLA+ models of the app or of its components. A scenario's run must be a behaviour of each model
   * that applies to it, checked with everystate after the scenario. The run is what the app records
   * with `observe()`, or for a model with `observe`, what plainsteps records itself.
   */
  plainstepsModel: Model | Model[] | undefined
  plainstepsConformance: void
  /**
   * How a scenario's Given tables become data: a `defineData` adapter, or the path of a module
   * whose default export is one, from the folder of playwright.config.ts. Set it per project to
   * run the same .feature over a fake back and over the real one.
   */
  plainstepsData: DataAdapter | string | undefined
  /** @internal This scenario's data: what the Given steps call, set up before them, cleaned after. */
  plainstepsScenario: ScenarioData
  /** @internal The models that apply to this scenario, and the steps plainsteps recorded for them. */
  plainstepsRun: { model: Model; trace: Observation[] }[]
}

const envMode = process.env.PLAINSTEPS_MODE as Mode | undefined

/** Playwright's `test` with the plainsteps fixtures. Pass it to playwright-bdd's `createBdd`. */
export const test = base.extend<PlainstepsFixtures>({
  plainstepsMode: [envMode ?? "bridge", { option: true }],
  plainstepsTimeout: [5_000, { option: true }],
  plainstepsModel: [undefined, { option: true }],
  plainstepsRun: async ({ plainstepsModel }, use, testInfo) => {
    const models = plainstepsModel ? [plainstepsModel].flat() : []
    const applies = (m: Model) => !m.tag || testInfo.tags.includes(m.tag)
    await use(models.filter(applies).map((model) => ({ model, trace: [] })))
  },
  plainstepsData: [undefined, { option: true }],
  plainstepsScenario: [
    async ({ page, request, baseURL, plainstepsData }, use, testInfo) => {
      const adapter = await loadAdapter(plainstepsData, testInfo)
      const scenario = new ScenarioData(adapter, { page, request, baseURL, marker: newMarker(), testInfo, state: {} })
      await scenario.setup()
      await use(scenario)
      try {
        await scenario.cleanup()
      } catch (error) {
        // A scenario that failed already says why: its cleanup's failure must not hide it.
        if (testInfo.status === testInfo.expectedStatus) throw error
        console.warn(`plainsteps: cleanup after a failed scenario failed too: ${error}`)
      }
    },
    { auto: true },
  ],
  plainsteps: async ({ page, plainstepsMode, plainstepsTimeout, plainstepsRun, plainstepsScenario }, use) => {
    const driver: Driver =
      plainstepsMode === "real" ? new RealDriver(page, plainstepsTimeout) : new BridgeDriver(page, plainstepsTimeout)
    // Once a page is open, it has loaded its data: a Given table after this is too late.
    const goto = driver.goto.bind(driver)
    driver.goto = (path) => {
      plainstepsScenario.pageLoaded()
      return goto(path)
    }
    const recorded = plainstepsRun.filter((run) => run.model.observe)
    await use(recorded.length ? recording(driver, page, recorded) : driver)
  },
  plainstepsConformance: [
    async ({ page, plainstepsRun }, use, testInfo) => {
      await use()
      if (!plainstepsRun.length) return
      const fromApp = page.isClosed()
        ? []
        : await page
            .evaluate((name) => (window as unknown as Record<string, Observation[] | undefined>)[name] ?? [], TRACE_GLOBAL)
            .catch(() => [] as Observation[])
      for (const run of plainstepsRun) {
        const trace = run.model.observe ? run.trace : fromApp
        const name = run.model.spec.split("/").pop()
        await testInfo.attach(`${name}.trace.jsonl`, { body: trace.map((o) => JSON.stringify(o)).join("\n"), contentType: "application/jsonl" })
        // A scenario that failed already says why; the model check speaks for the ones that passed.
        if (testInfo.status !== testInfo.expectedStatus) return
        const report = await conformance(run.model, trace)
        if (report) throw new Error(report)
      }
    },
    { auto: true },
  ],
})

/** The driver, recording each action and the component's state after it, as the models name them. */
function recording(driver: Driver, page: Page, runs: { model: Model; trace: Observation[] }[]): Driver {
  const observe = async () => {
    for (const run of runs) {
      const { component, vars } = run.model.observe!
      const state = await page.evaluate(
        ({ agentName, component, vars }) => {
          const agent = (window as unknown as Record<string, { snapshot(): Record<string, unknown>[] } | undefined>)[agentName]
          const entry = agent
            ?.snapshot()
            .find((c) => !c.offPage && (c.label === component || c.component === component))
          if (!entry) return null
          return Object.fromEntries(Object.entries(vars).map(([name, key]) => [name, entry[key]]))
        },
        { agentName: AGENT_GLOBAL, component, vars },
      )
      if (!state) throw new Error(`plainsteps: no component "${component}" in the bridge's snapshot to check ${run.model.spec} against.`)
      run.trace.push(run.trace.length ? { ...pending!, state } : { state })
    }
    pending = undefined
  }
  let pending: Observation | undefined
  return new Proxy(driver, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver)
      if (typeof value !== "function" || typeof key !== "string") return value
      if (key !== "goto" && !ACTIONS.includes(key)) return value.bind(target)
      return async (...args: unknown[]) => {
        await value.apply(target, args)
        if (key === "goto") for (const run of runs) run.trace.length = 0
        else pending = { action: key[0].toUpperCase() + key.slice(1), params: args }
        await observe()
      }
    },
  })
}

type Kind = "Given" | "When" | "Then"
type Run = (d: Driver, ...args: any[]) => Promise<void>
type Pattern = string | RegExp
export type StepDefinition = { kind: Kind; en: Pattern; fr: Pattern; run: Run }

const S = `"([^"]*)"`
const moves: Record<string, MoveVerb> = {
  next: "next", previous: "previous", first: "first", last: "last",
  suivant: "next", suivante: "next", précédent: "previous", précédente: "previous",
  premier: "first", première: "first", dernier: "last", dernière: "last",
}
// French words for the state keys a spec most often names.
const frKeys: Record<string, string> = {
  mois: "month", disposition: "layout", recherche: "query", "point d'ancrage": "snap point",
  "en lecture": "playing", visible: "visible",
}
/** Words the dedicated steps already mean, so "is <state>" leaves them alone. */
const OWN = "open|closed|checked|pressed|enabled|disabled|empty|expanded|collapsed"
const OWN_FR = "ouvert|ouverte|fermé|fermée|coché|cochée|enfoncé|enfoncée|activé|activée|désactivé|désactivée|vide|déplié|dépliée|replié|repliée"
const key = (words: string) => frKeys[words.trim().toLowerCase()] ?? words
const rows = (table: { raw(): string[][] }) => table.raw().map((row) => row[0])

/**
 * Every step plainsteps knows, in English and French. Exported for docs, and to put in an agent's
 * prompt so it composes specs from these steps only.
 */
export const steps: StepDefinition[] = [
  { kind: "Given", en: "I am on {string}", fr: "je suis sur {string}", run: (d, path) => d.goto(path) },

  // Values
  { kind: "When", en: "I type {string} in {string}", fr: "je saisis {string} dans {string}", run: (d, text, label) => d.type(label, text) },
  { kind: "When", en: "I set {string} to {string}", fr: "je règle {string} sur {string}", run: (d, label, value) => d.type(label, value) },
  { kind: "When", en: "I choose {string} in {string}", fr: "je choisis {string} dans {string}", run: (d, option, label) => d.choose(label, option) },
  { kind: "When", en: "I also choose {string} in {string}", fr: "je choisis aussi {string} dans {string}", run: (d, option, label) => d.chooseAlso(label, option) },
  { kind: "When", en: "I choose these in {string}:", fr: "je choisis ceux-ci dans {string} :", run: (d, label, table) => d.chooseMany(label, rows(table)) },
  {
    kind: "When",
    en: new RegExp(`^I set the ([a-z ]+) of ${S} to ${S}$`),
    fr: new RegExp(`^je règle (?:le |la |les |l')([a-zà-ÿ' ]+) de ${S} sur ${S}$`),
    run: (d, property, label, value) => d.setProperty(label, key(property), value),
  },
  { kind: "When", en: "I clear {string}", fr: "je vide {string}", run: (d, label) => d.clear(label) },
  { kind: "When", en: "I insert {string} in {string}", fr: "j'insère {string} dans {string}", run: (d, text, label) => d.insert(label, text) },
  { kind: "When", en: "I attach {string} to {string}", fr: "je joins {string} à {string}", run: (d, file, label) => d.attach(label, file) },
  { kind: "When", en: "I remove the file {string} from {string}", fr: "je retire le fichier {string} de {string}", run: (d, file, label) => d.detach(label, file) },

  // Toggles and items
  { kind: "When", en: "I check {string}", fr: "je coche {string}", run: (d, label) => d.setChecked(label, true) },
  { kind: "When", en: "I uncheck {string}", fr: "je décoche {string}", run: (d, label) => d.setChecked(label, false) },
  { kind: "When", en: "I check {string} in {string}", fr: "je coche {string} dans {string}", run: (d, item, label) => d.checkItem(label, item, true) },
  { kind: "When", en: "I uncheck {string} in {string}", fr: "je décoche {string} dans {string}", run: (d, item, label) => d.checkItem(label, item, false) },
  { kind: "When", en: "I check all in {string}", fr: "je coche tout dans {string}", run: (d, label) => d.all(label, "check") },
  { kind: "When", en: "I uncheck all in {string}", fr: "je décoche tout dans {string}", run: (d, label) => d.all(label, "uncheck") },
  { kind: "When", en: "I expand all in {string}", fr: "je déplie tout dans {string}", run: (d, label) => d.all(label, "expand") },
  { kind: "When", en: "I collapse all in {string}", fr: "je replie tout dans {string}", run: (d, label) => d.all(label, "collapse") },
  { kind: "When", en: "I expand {string} in {string}", fr: "je déplie {string} dans {string}", run: (d, item, label) => d.expandItem(label, item, true) },
  { kind: "When", en: "I collapse {string} in {string}", fr: "je replie {string} dans {string}", run: (d, item, label) => d.expandItem(label, item, false) },

  // Buttons, places, motion
  { kind: "When", en: "I press {string}", fr: "j'appuie sur {string}", run: (d, name) => d.press(name) },
  { kind: "When", en: "I press {string} on {string}", fr: "j'appuie sur {string} pour {string}", run: (d, button, row) => d.pressOn(row, button) },
  { kind: "When", en: "I open {string}", fr: "j'ouvre {string}", run: (d, path) => d.open(path) },
  { kind: "When", en: "I close {string}", fr: "je ferme {string}", run: (d, path) => d.close(path) },
  {
    kind: "When",
    en: new RegExp(`^I go to the (next|previous|first|last) (?:page|slide|month|item|one) of ${S}$`),
    fr: new RegExp(`^je vais (?:au|à la) (?:page |mois |diapositive )?(suivant|suivante|précédent|précédente|premier|première|dernier|dernière) (?:de|dans) ${S}$`),
    run: (d, verb, label) => d.move(label, moves[verb]),
  },
  {
    kind: "When",
    en: "I move {string} to {string} in {string}",
    fr: "je déplace {string} vers {string} dans {string}",
    run: (d, item, place, container) => d.moveTo(container, item, place),
  },
  { kind: "When", en: "I increase {string}", fr: "j'augmente {string}", run: (d, label) => d.move(label, "increment") },
  { kind: "When", en: "I decrease {string}", fr: "je diminue {string}", run: (d, label) => d.move(label, "decrement") },
  { kind: "When", en: "I play {string}", fr: "je lance {string}", run: (d, label) => d.move(label, "play") },
  { kind: "When", en: "I pause {string}", fr: "je mets en pause {string}", run: (d, label) => d.move(label, "pause") },
  { kind: "When", en: "I call {string} on {string}", fr: "j'appelle {string} sur {string}", run: (d, action, label) => d.call(label, action, []) },
  {
    kind: "When",
    en: "I call {string} on {string} with {string}",
    fr: "j'appelle {string} sur {string} avec {string}",
    run: (d, action, label, args) => d.call(label, action, [parseArg(args)]),
  },
  {
    kind: "When",
    en: "I call {string} on {string} with {string} and {string}",
    fr: "j'appelle {string} sur {string} avec {string} et {string}",
    run: (d, action, label, a, b) => d.call(label, action, [parseArg(a), parseArg(b)]),
  },

  // Checks
  { kind: "Then", en: "{string} is {string}", fr: "{string} vaut {string}", run: (d, label, value) => d.expectValue(label, value) },
  { kind: "Then", en: "{string} includes {string}", fr: "{string} contient {string}", run: (d, label, value) => d.expectHas(label, value, true) },
  { kind: "Then", en: "{string} does not include {string}", fr: "{string} ne contient pas {string}", run: (d, label, value) => d.expectHas(label, value, false) },
  { kind: "Then", en: "{string} is checked", fr: "{string} est coché/cochée", run: (d, label) => d.expectChecked(label, true) },
  { kind: "Then", en: "{string} is not checked", fr: "{string} n'est pas coché/cochée", run: (d, label) => d.expectChecked(label, false) },
  { kind: "Then", en: "{string} is pressed", fr: "{string} est enfoncé/enfoncée", run: (d, label) => d.expectPressed(label, true) },
  { kind: "Then", en: "{string} is not pressed", fr: "{string} n'est pas enfoncé/enfoncée", run: (d, label) => d.expectPressed(label, false) },
  { kind: "Then", en: "{string} is open", fr: "{string} est ouvert/ouverte", run: (d, label) => d.expectOpen(label, true) },
  { kind: "Then", en: "{string} is closed", fr: "{string} est fermé/fermée", run: (d, label) => d.expectOpen(label, false) },
  { kind: "Then", en: "{string} is expanded in {string}", fr: "{string} est déplié/dépliée dans {string}", run: (d, item, label) => d.expectExpanded(label, item, true) },
  { kind: "Then", en: "{string} is collapsed in {string}", fr: "{string} est replié/repliée dans {string}", run: (d, item, label) => d.expectExpanded(label, item, false) },
  {
    kind: "Then",
    en: new RegExp(`^the ([a-z ]+) of ${S} is ${S}$`),
    fr: new RegExp(`^(?:le |la |les |l')([a-zà-ÿ' ]+) de ${S} vaut ${S}$`),
    run: (d, property, label, value) => d.expectProperty(label, key(property), value),
  },
  { kind: "Then", en: "{string} is empty", fr: "{string} est vide", run: (d, label) => d.expectEmpty(label, true) },
  { kind: "Then", en: "{string} is not empty", fr: "{string} n'est pas vide", run: (d, label) => d.expectEmpty(label, false) },
  {
    // "Featured" is playing, "Password" is visible: any true-or-false state the component reports.
    kind: "Then",
    en: new RegExp(`^${S} is (not )?(?!(?:${OWN})$)([a-z]+)$`),
    fr: new RegExp(`^${S} (n'est pas|est) (?!(?:${OWN_FR})$)([a-zà-ÿ ]+)$`),
    run: (d, label, not, state) =>
      d.expectProperty(label, key(state), String(!(not === "not " || not === "n'est pas"))),
  },
  { kind: "Then", en: "{string} is disabled", fr: "{string} est désactivé/désactivée", run: (d, label) => d.expectDisabled(label, true) },
  { kind: "Then", en: "{string} is enabled", fr: "{string} est activé/activée", run: (d, label) => d.expectDisabled(label, false) },
  {
    kind: "Then",
    en: "{string} follows the {string} pattern",
    fr: "{string} suit le modèle {string}",
    run: (d, label, pattern) => d.expectPattern(label, pattern),
  },
  { kind: "Then", en: "I see {string}", fr: "je vois {string}", run: (d, text) => d.see(text, true) },
  { kind: "Then", en: "I don't see {string}", fr: "je ne vois pas {string}", run: (d, text) => d.see(text, false) },
]

/** The Given steps that put a scenario's data in place, through the app's adapter (`defineData`). */
export type DataStepDefinition = {
  en: RegExp
  fr: RegExp
  run: (data: ScenarioData, step: string, ...args: any[]) => Promise<void>
}

type Table = { hashes(): Row[] }
// A kind is what the spec calls the data, as the adapter's tables name it: "conversations", "notes de frais".
const KIND_EN = "([a-z][a-z' -]*?)"
const KIND_FR = "([a-zà-ÿ][a-zà-ÿ' -]*?)"
// Before the colon, a comment the step ignores: "the orders, newest first:".
const COMMENT = "(?:, [^:]*)?"
const COLON_FR = "[ \u00a0]?:"

export const dataSteps: DataStepDefinition[] = [
  {
    en: new RegExp(`^the ${KIND_EN}${COMMENT}:$`),
    fr: new RegExp(`^les ${KIND_FR}${COMMENT}${COLON_FR}$`),
    run: (data, step, kind: string, table: Table) => data.table(kind, tableRows(table), step),
  },
  {
    en: new RegExp(`^(\\d+) more ${KIND_EN}$`),
    fr: new RegExp(`^(\\d+) autres ${KIND_FR}$`),
    run: (data, step, count: string, kind: string) => data.more(kind, Number(count), step),
  },
  {
    en: new RegExp(`^I am signed in as ${S}$`),
    fr: new RegExp(`^je suis connectée? en tant que ${S}$`),
    run: (data, step, account: string) => data.login(account, step),
  },
]

type Handler = (fixtures: any, ...args: any[]) => Promise<void>
type StepFn = (pattern: Pattern, fn: Handler) => unknown
type Bdd = Record<Kind, StepFn>

/**
 * Registers the universal steps on playwright-bdd's `createBdd(test)`.
 * Components are named by their label, optionally with their place: "Notifications > Email > Weekly digest".
 */
export function registerSteps(bdd: Bdd) {
  for (const step of steps) {
    // Cucumber checks a step function's arity against its pattern, so no rest parameters here.
    const arity = step.run.length - 1
    const run = step.run
    const handlers: Handler[] = [
      ({ plainsteps }) => run(plainsteps),
      ({ plainsteps }, a) => run(plainsteps, a),
      ({ plainsteps }, a, b) => run(plainsteps, a, b),
      ({ plainsteps }, a, b, c) => run(plainsteps, a, b, c),
      ({ plainsteps }, a, b, c, d) => run(plainsteps, a, b, c, d),
    ]
    bdd[step.kind](step.en, handlers[arity])
    bdd[step.kind](step.fr, handlers[arity])
  }
  // Cucumber checks arity here too: one capture (the account), or two (a table or a count).
  for (const step of dataSteps) {
    const handler: Handler =
      step.run.length === 3
        ? ({ plainstepsScenario, $step }, a) => step.run(plainstepsScenario, $step.title, a)
        : ({ plainstepsScenario, $step }, a, b) => step.run(plainstepsScenario, $step.title, a, b)
    for (const pattern of [step.en, step.fr]) {
      bdd.Given(pattern, handler)
    }
  }
}
