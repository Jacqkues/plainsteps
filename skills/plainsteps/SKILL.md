---
name: plainsteps
description: Write and run Gherkin specs for apps built with UI SDK, its components or ones built from its behaviors with definePrimitive, using plainsteps' universal steps, in both the agent-bridge and real-browser modes. Use when adding or changing a feature in a UI SDK app (React, Vue, Svelte, Solid or Web Components), when asked for acceptance tests, BDD scenarios, non-regression tests or .feature files, before rewriting or migrating a page, when a scenario needs data from an API, when a plainsteps scenario fails, or when setting plainsteps up in a project.
---

# plainsteps

plainsteps is a library of Gherkin steps for apps built with [UI SDK](https://github.com/vercel-labs/ui): UI SDK's components, and the ones an app builds from its behaviors with `definePrimitive`. A spec names components by their label and says what a person does and sees. The same `.feature` runs in two modes:

- `bridge`: through UI SDK's agent bridge, the way an AI agent drives the UI.
- `real`: in a real browser, with clicks, keys and accessible names, the way a person does.

You only compose the steps below. Never write step definitions, selectors or Playwright code for a scenario: a step you write yourself can check nothing and still pass. The one thing you write besides `.feature` files is a data adapter (see *A scenario's data*): it puts data in place and checks nothing.

## Set it up

Check first: if `steps/plainsteps.ts` imports `registerSteps` and the app calls `exposeAgent()`, it's already set up.

1. Install: `pnpm add -D plainsteps playwright-bdd @playwright/test`, then `npx playwright install chromium`.
2. In the app's entry file, in dev or test builds only:
   ```ts
   import { exposeAgent } from "plainsteps/expose"
   if (import.meta.env.DEV) exposeAgent()
   ```
3. `steps/plainsteps.ts`:
   ```ts
   import { registerSteps, test } from "plainsteps"
   import { createBdd } from "playwright-bdd"
   export { test }
   registerSteps(createBdd(test))
   ```
4. `playwright.config.ts`, with both modes:
   ```ts
   import { defineConfig } from "@playwright/test"
   import type { PlainstepsFixtures } from "plainsteps"
   import { defineBddConfig } from "playwright-bdd"

   const testDir = defineBddConfig({ features: "features/**/*.feature", steps: "steps/**/*.ts" })

   export default defineConfig<PlainstepsFixtures>({
     testDir,
     use: { baseURL: "http://localhost:5173" },
     projects: [
       { name: "bridge", use: { plainstepsMode: "bridge" }, grepInvert: /@real/ },
       { name: "real", use: { plainstepsMode: "real" }, grepInvert: /@bridge/ },
     ],
     webServer: { command: "pnpm dev", url: "http://localhost:5173" },
   })
   ```
5. Run: `npx bddgen && npx playwright test`.

## Write a spec

Write the spec before the code when you add a feature: it fails red first, then goes green.

- **Name things by what's on screen.** A component's label (`"Project name"`), a button's text (`"Save settings"`), an item's label (`"Private"`, not its value `"private"`). When two components share a label, put the place first: `"Email > Weekly digest"`. A place is a tab, a section or any labelled region.
- **Say what a person does or sees.** `I press "Show password"` then `"Password" is visible`, not `I set the visible of "Password" to "true"`. `I type "calc" in "Search commands"`, not `I set the query of …`.
- **Use `I call` only as a last resort.** If a step can only be written as `I call "rotate" on "Photo"`, the screen probably lacks a control. Say so to the user instead of hiding it in the spec.
- **One behaviour per scenario**, with a title that says it in words: `Scenario: A receipt above 25 €`.
- **Check the outcome, not the steps taken.** End with the `Then` that proves the feature: the value, the text, the state.
- **Use `Scenario Outline` with `Examples`** for rules over several values, like rates or caps.
- **Tags:** `@bridge` for a scenario a person can't do on that screen (a drag, or an action with no control), `@real` for one the bridge can't see (a plain `<button>` that isn't a UI SDK component).
- **Give components accessible names.** If a component has no label, or is named after something that changes (a calendar named by its month), add an `aria-label` or a field label in the app rather than writing around it.
- **Put the data in the scenario.** A total, a list or a signed-in user comes from a Given table in the spec, never from a fixture file or what a test account happens to hold.
- In French, start the file with `# language: fr` and use the French steps.

## The steps

`{s}` is a quoted string. Every step works in both modes unless noted.

**Given / navigation**

| English | Français |
| --- | --- |
| `I am on {s}` | `je suis sur {s}` |

**When: values**

| English | Français | Notes |
| --- | --- | --- |
| `I type {s} in {s}` | `je saisis {s} dans {s}` | a field, or a list's search box |
| `I set {s} to {s}` | `je règle {s} sur {s}` | numbers, ISO dates `2026-11-25`, times `14:15`, colors `#ff0000`, a split's first panel |
| `I choose {s} in {s}` | `je choisis {s} dans {s}` | by the item's label |
| `I also choose {s} in {s}` | `je choisis aussi {s} dans {s}` | one more item |
| `I choose these in {s}:` + a one-column table | `je choisis ceux-ci dans {s} :` | several items |
| `I clear {s}` | `je vide {s}` | |
| `I insert {s} in {s}` | `j'insère {s} dans {s}` | adds to the text |
| `I attach {s} to {s}` | `je joins {s} à {s}` | a file name; by the button or the file list's name |
| `I remove the file {s} from {s}` | `je retire le fichier {s} de {s}` | |
| `I set the <state> of {s} to {s}` | `je règle la <state> de {s} sur {s}` | page, month… any state the component sets |

**When: toggles, items, buttons**

| English | Français |
| --- | --- |
| `I check {s}` / `I uncheck {s}` | `je coche {s}` / `je décoche {s}` |
| `I check {s} in {s}` / `I uncheck {s} in {s}` | `je coche {s} dans {s}` / `je décoche {s} dans {s}` |
| `I check all in {s}` / `I uncheck all in {s}` | `je coche tout dans {s}` / `je décoche tout dans {s}` |
| `I expand {s} in {s}` / `I collapse {s} in {s}` | `je déplie {s} dans {s}` / `je replie {s} dans {s}` |
| `I expand all in {s}` / `I collapse all in {s}` | `je déplie tout dans {s}` / `je replie tout dans {s}` |
| `I press {s}` | `j'appuie sur {s}` |
| `I press {s} on {s}` (a row's button or menu item) | `j'appuie sur {s} pour {s}` |
| `I open {s}` / `I close {s}` | `j'ouvre {s}` / `je ferme {s}` |
| `I go to the next page of {s}` (next, previous, first, last; page, slide, month, item) | `je vais à la page suivante de {s}` |
| `I move {s} to {s} in {s}` | `je déplace {s} vers {s} dans {s}` |
| `I increase {s}` / `I decrease {s}` | `j'augmente {s}` / `je diminue {s}` |
| `I play {s}` / `I pause {s}` | `je lance {s}` / `je mets en pause {s}` |
| `I call {s} on {s}` (`with {s}`, `with {s} and {s}`) | `j'appelle {s} sur {s}` (`avec {s}`, `avec {s} et {s}`) |

**Then**

| English | Français |
| --- | --- |
| `{s} is {s}` (a value, or a row's text) | `{s} vaut {s}` |
| `{s} is empty` / `is not empty` | `{s} est vide` / `n'est pas vide` |
| `{s} includes {s}` / `does not include {s}` | `{s} contient {s}` / `ne contient pas {s}` |
| `{s} is checked` / `is not checked` | `{s} est coché` / `n'est pas coché` |
| `{s} is pressed` / `is not pressed` | `{s} est enfoncé` / `n'est pas enfoncé` |
| `{s} is open` / `is closed` | `{s} est ouvert` / `est fermé` |
| `{s} is expanded in {s}` / `is collapsed in {s}` | `{s} est déplié dans {s}` / `est replié dans {s}` |
| `{s} is disabled` / `is enabled` | `{s} est désactivé` / `est activé` |
| `{s} is <state>` / `is not <state>` (any true-or-false state: playing, visible…) | `{s} est <état>` / `n'est pas <état>` |
| `the <state> of {s} is {s}` (page, month, count…) | `la <state> de {s} vaut {s}` |
| `{s} follows the {s} pattern` (listbox, menu, tabs, radio group, tree, dialog, combobox, slider, switch, checkbox…) | `{s} suit le modèle {s}` |
| `I see {s}` / `I don't see {s}` | `je vois {s}` / `je ne vois pas {s}` |

To list the steps from code: `import { steps, dataSteps } from "plainsteps"`.

## A scenario's data

When the page loads data from an API, each scenario declares it and starts from nothing else:

| English | Français | Notes |
| --- | --- | --- |
| `the <kind>:` + a table | `les <kind> :` + a table | one row per item, columns as the adapter reads them; `the <kind>, newest first:` adds a comment |
| `8 more <kind>` | `8 autres <kind>` | 8 items the adapter names itself (rows holding only `#`, 1 to 8) |
| `I am signed in as {s}` | `je suis connecté(e) en tant que {s}` | |

- **Data and sign-in come before `I am on`.** The page loads its data when it opens; plainsteps refuses a table after that.
- **Shared data goes in the `Background`**, what only one scenario needs in that scenario. Say only what the scenario's `Then` depends on.
- **The adapter is the app's.** `defineData({ setup, tables, login, cleanup })` from `plainsteps`, as the default export of a module, picked per Playwright project with `use: { plainstepsData: "./data/fake-back.ts" }`. `ctx` has `page`, `request`, `baseURL`, `state` and `marker`, unique to the scenario's run.
- **A fake back** answers the app's API with `page.route`, matched by path (`url.pathname.startsWith("/api/")`, not `**/api/**`, which catches the app's modules too), from what the tables put in `ctx.state`. Answer an unknown call with an error that names it. Keep the app's real API client: fake the network, not the module.
- **The real back** in a test environment: the tables call its test routes, rows carry `ctx.marker`, `cleanup` removes them. A shared test account isn't empty, so a total there counts everything it holds: use an account of its own, emptied in `setup`.
- Both adapters read a table the same way: put that in one shared function.
- The repository's [docs/data.md](https://github.com/Jacqkues/plainsteps/blob/main/docs/data.md) and `examples/react-notes` have a full example.

## Protect a page before you rewrite it

Non-regression in BDD: describe what a page does today, then change it under the same scenarios.

1. **One `.feature` per page or journey**, named after what a person does there (`Find and tidy my conversations`), one scenario per behaviour: what it shows, each control, each rule (search, filters, pagination, rename, delete and its cancel).
2. **Read the current page and its data calls** to list the behaviours. Write the data each one needs in its Given tables, and a fake-back adapter for the calls the page makes.
3. **Run it against the current page.** What fails there is a finding, not something to write around: usually a control without an accessible name, sometimes a bug. Report both to the user. Making the old page testable (names, labels) is often the first change.
4. **Rewrite the page.** The same scenarios must pass, in both modes. Change a scenario only when the user agrees the behaviour should change, and say so.
5. **Keep the suite.** Over the fake back it runs on every change; over the real back, in a test environment, it catches what the fake can't.

## Run and read failures

- `npx bddgen && npx playwright test` runs both modes. `--project bridge` or `--project real` runs one.
- A failure message says what the page holds, like `"Priya Shah" is "Priya Shah Member", not "Admin"`, or how to fix the name: `Put the one you mean first, like "Email > Deploy failures"`. Read it before changing anything.
- **Fails in both modes:** the app is wrong, or the spec is. Fix the app when the spec states the intended behaviour.
- **Passes in bridge, fails in real:** a person can't do it. Usually a missing accessible name, a control that isn't reachable, or a part that does the wrong thing. Fix the app.
- **Passes in real, fails in bridge:** the bridge can't see that markup, often a plain HTML element instead of a UI SDK component. Use the UI SDK component, or tag the scenario `@real` if that's intended.
- `real browser: "…" has no person-level equivalent` means the step has no gesture there. Tag the scenario `@bridge` and tell the user which control is missing.
- Never weaken a `Then` or delete a scenario to make the suite pass.

## Components the app builds

A component made with `definePrimitive` works with the same steps:

- Declare what an agent may call: `agent: { actions: ["pick"] }`. `I choose` uses `setValue`, or the component's only value action. `I increase` uses `increment`, `increase` or `add`. `I move` uses `moveCard`, `moveItem` or `move`.
- Name the component where it renders: `aria-label="Mood"`.
- Give repeated parts of the same slot a `value` (or `id`) prop, like each card's arrows. Without it, UI SDK can't tell them apart, and only the real mode will see a press land on the wrong one.
- `"Mood" follows the "radio group" pattern` checks roles, names, focus and keys with UI SDK's `checkPattern`.

## TLA+ models (optional)

When the app has business rules with several actors or states, plainsteps can check runs against a TLA+ model with [everystate](https://github.com/mattzcarey/everystate):

- Record the model's actions in the app: `observe("Approve", { p: me, i: id }, { exp: modelState(expenses) })` from `plainsteps/expose`.
- Set `use: { plainstepsModel: { spec: "spec/App.tla" } }` in the Playwright config. Each scenario's run is then checked against the spec.
- `simulate()` from `plainsteps/model` draws random behaviours to turn into scenarios.

The repository's [docs/models.md](https://github.com/Jacqkues/plainsteps/blob/main/docs/models.md) has a full example.
