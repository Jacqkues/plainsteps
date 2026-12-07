# plainsteps

**Gherkin steps for anything built with [UI SDK](https://github.com/vercel-labs/ui): its components, and the ones your app builds from its behaviors.** Write the spec in plain words and name components by their label. The same `.feature` runs twice: through UI SDK's agent bridge, the way an AI agent sees your UI, and in a real browser, the way a person uses it.

![The UI SDK agent benchmark task as one scenario: red before the feature exists, green after](https://raw.githubusercontent.com/Jacqkues/plainsteps/main/assets/red-to-green.gif)

```gherkin
Scenario: Rename, invite, prune and tune notifications
  Given I am on "/"
  When I type "Atlas" in "Project name"
  And I choose "Internal" in "Visibility"
  And I press "Make admin" on "Priya Shah"
  And I press "Remove" on "Tom Becker"
  And I press "Remove"
  And I uncheck "Email > Weekly digest"
  And I press "Save settings"
  Then I see "Settings saved"
  And "Priya Shah" is "Admin"
```

This is the task from UI SDK's own [agent benchmark](https://github.com/vercel-labs/ui/tree/main/benchmarks/agent). It uses no selectors, and you write no step code.

## How it works

UI SDK is a library of behaviors: roving focus, selection, popups, typeahead and more. Its own components are built from them, and so are the ones your app builds with `definePrimitive`. Every component declares the actions an agent may call, and the agent bridge describes each one by its label, its state and those actions. plainsteps keeps no list of components: it maps plain sentences onto what each one declares, so one vocabulary covers UI SDK's components and yours alike.

| Mode               | Drives the page with                          | It proves                                       |
| ------------------ | --------------------------------------------- | ----------------------------------------------- |
| `bridge` (default) | UI SDK's agent bridge: `snapshot()`, `act()`  | An agent can do the task.                       |
| `real`             | Playwright: roles, names, clicks and keys     | A person can do it, through what's on screen.   |

A scenario that passes in one mode and fails in the other has found a gap, like a switch the bridge can name but a screen reader can't.

The bridge also finds a component behind a closed tab or section, matches names regardless of case and accents, and refuses an ambiguous name with an error that says how to fix it:

```
agent bridge: "Deploy failures" is in 2 closed sections: Notifications > Email, Notifications > Slack.
Put the one you mean first, like "Email > Deploy failures".
```

## Getting started

```sh
pnpm add -D plainsteps playwright-bdd @playwright/test
```

**1. Expose the bridge in your app**, in dev or test builds only:

```ts
// main.tsx
import { exposeAgent } from "plainsteps/expose"

if (import.meta.env.DEV) exposeAgent()
```

**2. Register the steps:**

```ts
// steps/plainsteps.ts
import { registerSteps, test } from "plainsteps"
import { createBdd } from "playwright-bdd"

export { test }
registerSteps(createBdd(test))
```

**3. Run every feature in both modes:**

```ts
// playwright.config.ts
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

```sh
npx bddgen && npx playwright test
```

**For a coding agent**, [`skills/plainsteps/SKILL.md`](https://github.com/Jacqkues/plainsteps/blob/main/skills/plainsteps/SKILL.md) teaches it to set plainsteps up, write specs from these steps only, and read failures in both modes.

## The steps

Name a component by its label. When two share a label, put the place first: `"Email > Weekly digest"`. Every step also has a French version (`# language: fr`), and `steps` exports them all.

| Step | What it does |
| --- | --- |
| `I am on "/settings"` | opens the page |
| `I type "Atlas" in "Project name"` | types in a field, or in a list's search box |
| `I set "Volume" to "40"` | sets a number, date, time, color or split |
| `I choose "Private" in "Visibility"` | picks one item, by its label |
| `I also choose "Billing" in …` / `I choose these in …:` + a table | picks several |
| `I check "Weekly digest"` / `I uncheck …` | flips a checkbox or switch |
| `I check "Olives" in "Toppings"` / `I check all in …` | ticks items in a group or tree |
| `I expand "src" in "Files"` / `I collapse …` / `I expand all in …` | opens tree branches |
| `I press "Save"` / `I press "Remove" on "Jane Doe"` | presses a button, or a row's button or menu item |
| `I open "Notifications > Email"` / `I close …` | opens a dialog, menu, tab or section |
| `I go to the next page of "Pagination"` | next, previous, first, last |
| `I increase "Quantity"` / `I decrease …` / `I play …` / `I pause …` | steps a value, plays media |
| `I move "Fix login" to "Done" in "Sprint board"` | moves an item between places |
| `I attach "report.pdf" to "Receipt"` / `I remove the file …` | adds or removes a file |
| `I clear "Search"` / `I insert "hello" in "Message"` | empties a field, adds to it |
| `I set the page of "Pagination" to "4"` | sets any state the component reports |
| `I call "rotate" on "Photo"` (`with "90"`) | any declared action: an escape hatch |
| `"Project name" is "Atlas"` | the value, or a row's text |
| `"Website" is empty` / `is not empty` | no text, choice or file |
| `"Toppings" includes "Olives"` / `does not include` | one value among several |
| `"Weekly digest" is checked` · `"Bold" is pressed` · `"Share" is open` · `"Save" is disabled` | and their opposites |
| `"Featured" is playing` / `is not playing` | any true-or-false state |
| `"src" is expanded in "Files"` | a tree branch |
| `the page of "Pagination" is "2"` | any state the component reports |
| `"Mood" follows the "radio group" pattern` | runs UI SDK's `checkPattern` on it |
| `I see "Saved"` / `I don't see "Saved"` | page text |

Tag a scenario `@bridge` when a person can't do it on that screen, `@real` when the bridge can't see the markup (a plain `<button>`), and run both modes to find these.

## A scenario's data

A scenario says what data there is, in Given tables, and starts from nothing else:

```gherkin
Given the notes:
  | title     |
  | Groceries |
And 9 more notes
And I am signed in as "Alice"
And I am on "/"
```

The app writes an adapter that puts the data in place, one per place the spec runs: a fake back in the page, or the real back's test routes. Pick it per Playwright project with `plainstepsData`. plainsteps sets it up before each scenario, cleans up after, and refuses data declared after the page opened. See [docs/data.md](https://github.com/Jacqkues/plainsteps/blob/main/docs/data.md).

## Components built from UI SDK's behaviors

A component your app builds with `definePrimitive` works with the same steps as UI SDK's own. Through the bridge, a step takes the action the component declares for it: `I choose` calls a mood picker's `pick`, `I increase` a counter's `add`. In a real browser, plainsteps finds the component with UI SDK's `elementOf` and reaches the state the step asks for by clicking and pressing keys on its parts, reading the state after each move. Writing specs for four such components found two bugs the bridge alone missed. See [docs/components.md](https://github.com/Jacqkues/plainsteps/blob/main/docs/components.md).

## TLA+ models

plainsteps works with [everystate](https://github.com/mattzcarey/everystate), a TLA+ model checker in Rust. It checks an app's rules, checks every scenario's run against the model, and generates scenarios from it. In the expense example, the model found two approval bugs that 31 hand-written scenarios missed. plainsteps also checks itself against models of UI SDK components and of its own steps. See [docs/models.md](https://github.com/Jacqkues/plainsteps/blob/main/docs/models.md).

## Examples

- [`react-settings`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-settings): UI SDK's benchmark screen, the scenario above.
- [`react-gallery`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-gallery): one page per UI SDK component, 71 scenarios, plus four components built with `definePrimitive`.
- [`react-expenses`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-expenses): an expense app with real business rules and a TLA+ model.
- [`react-notes`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-notes): notes loaded from an API, over data each scenario declares, run over a fake back and over a real one.

```sh
pnpm install
pnpm --filter react-settings exec playwright install chromium
pnpm test   # builds the package, runs every example in both modes
```

## Limits

- UI SDK is in beta. plainsteps is tested against `@ui-sdk/core@0.1.0-beta.24`.
- In a real browser, a change a person makes by dragging isn't reachable yet: tag the scenario `@bridge`.
- A state no ARIA attribute shows, like a counter's count, is read from the bridge in both modes.

## Credits

The settings screen is adapted from UI SDK's agent benchmark, and the gallery copies UI SDK's component examples (Apache 2.0, Vercel). See each example's NOTICE. plainsteps isn't affiliated with Vercel.

MIT
