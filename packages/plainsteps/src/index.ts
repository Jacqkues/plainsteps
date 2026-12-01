import { test as base } from "playwright-bdd"
import { BridgeDriver } from "./bridge.js"
import { parseArg, type AllVerb, type Driver, type Mode, type MoveVerb } from "./driver.js"
import { RealDriver } from "./real.js"
import { TRACE_GLOBAL } from "./constants.js"
import { conformance, type Model, type Observation } from "./model.js"

export { BridgeDriver } from "./bridge.js"
export { RealDriver } from "./real.js"
export { AGENT_GLOBAL, TRACE_GLOBAL } from "./constants.js"
export { conformance, simulate, type Model, type Observation, type SimulatedStep } from "./model.js"
export { NotInRealMode, type AllVerb, type Driver, type Mode, type MoveVerb } from "./driver.js"

export type PlainstepsFixtures = {
  /** `bridge` (default) drives the UI SDK agent bridge, `real` drives the browser like a person. */
  plainstepsMode: Mode
  /** How long a Then step waits for the page to settle, in milliseconds. */
  plainstepsTimeout: number
  plainsteps: Driver
  /**
   * A TLA+ model of the app. When set, the run each scenario records with `observe()` must be a
   * behaviour of the spec, checked with everystate after the scenario.
   */
  plainstepsModel: Model | undefined
  plainstepsConformance: void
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
  plainstepsModel: [undefined, { option: true }],
  plainstepsConformance: [
    async ({ page, plainstepsModel }, use, testInfo) => {
      await use()
      if (!plainstepsModel || page.isClosed()) return
      const trace = await page
        .evaluate((name) => (window as unknown as Record<string, Observation[] | undefined>)[name] ?? [], TRACE_GLOBAL)
        .catch(() => [] as Observation[])
      await testInfo.attach("model-trace.jsonl", { body: trace.map((o) => JSON.stringify(o)).join("\n"), contentType: "application/jsonl" })
      // A scenario that failed already says why; the model check speaks for the ones that passed.
      if (testInfo.status !== testInfo.expectedStatus) return
      const report = await conformance(plainstepsModel, trace)
      if (report) throw new Error(report)
    },
    { auto: true },
  ],
})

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
const frKeys: Record<string, string> = { mois: "month", disposition: "layout", recherche: "query", "point d'ancrage": "snap point" }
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
  { kind: "Then", en: "{string} is disabled", fr: "{string} est désactivé/désactivée", run: (d, label) => d.expectDisabled(label, true) },
  { kind: "Then", en: "{string} is enabled", fr: "{string} est activé/activée", run: (d, label) => d.expectDisabled(label, false) },
  { kind: "Then", en: "I see {string}", fr: "je vois {string}", run: (d, text) => d.see(text, true) },
  { kind: "Then", en: "I don't see {string}", fr: "je ne vois pas {string}", run: (d, text) => d.see(text, false) },
]

type Handler = (fixtures: { plainsteps: Driver }, ...args: any[]) => Promise<void>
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
    ]
    bdd[step.kind](step.en, handlers[arity])
    bdd[step.kind](step.fr, handlers[arity])
  }
}
