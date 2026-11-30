# plainsteps

**One Gherkin step library for every [UI SDK](https://github.com/vercel-labs/ui) component.** Write the spec in plain words and name components by their label. The same `.feature` runs twice: once through UI SDK's agent bridge, the way an AI agent sees your UI, and once in a real browser, the way a person uses it.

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

This is the task from UI SDK's own [agent benchmark](https://github.com/vercel-labs/ui/tree/main/benchmarks/agent), written as a spec. The scenario uses no selectors, and you write no step code for this feature.

## Why it works

UI SDK's agent bridge (`createAgent()`) describes every component by **label, state and actions**, and lets you act on it by name: `act({ steps: [{ ref: "Project name", action: "setValue", args: ["Atlas"] }] })`. Every component speaks this same small language, so a handful of generic steps covers all of them: inputs, selects, switches, menus, tabs, accordions and dialogs.

The bridge also does the tedious part of end-to-end tests for you:

- **It finds a component behind a closed tab or section.** `I uncheck "Weekly digest"` opens Notifications, then Email, then flips the switch.
- **It matches names regardless of case and accents.** `"Region"` finds "Région".
- **It refuses ambiguous names, and its errors make good test failures:**
  ```
  agent bridge: "Deploy failures" is in 2 closed sections: Notifications > Email, Notifications > Slack.
  Put the one you mean first, like "Email > Deploy failures".
  agent bridge: Actions for Priya Shah (c22) is "Priya Shah Member", not "Admin".
  ```

For an AI coding agent this matters even more. When it can only **compose** these steps and never writes step code, it can't write a `Then` that checks nothing.

## Two modes, one spec

| Mode               | Drives the page with                                    | It proves                                                       |
| ------------------ | ------------------------------------------------------- | --------------------------------------------------------------- |
| `bridge` (default) | `window.__uiSdkAgent.act(...)`, the UI SDK agent bridge | An agent can do the task with the bridge's three tools.         |
| `real`             | Playwright roles, names, real clicks and keystrokes     | A person can do it, through accessible names that really exist. |

When a scenario passes in one mode and fails in the other, you have found a gap, for example a switch the bridge can name but that has no accessible label. In the example below, both modes take about the same time (15 scenario runs in 9.9 s with the bridge and 10.2 s in a real browser, on one worker). Use the bridge for what it checks, not for speed.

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

You can add your own steps with the same `createBdd(test)`.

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
    { name: "bridge", use: { plainstepsMode: "bridge" } },
    { name: "real", use: { plainstepsMode: "real" } },
  ],
  webServer: { command: "pnpm dev", url: "http://localhost:5173" },
})
```

```sh
npx bddgen && npx playwright test
```

`PLAINSTEPS_MODE=real` also sets the default mode, and `plainstepsTimeout` (5 s by default) sets how long a `Then` waits for the page.

## The steps

Write a component's name as its label. When two components share a label, put the place first: `"Email > Deploy failures"` or `"Notifications > Email > Weekly digest"`. A place can be a tab, a section or any labelled region.

| English                                | Français                                    | Bridge call                                  |
| -------------------------------------- | ------------------------------------------- | -------------------------------------------- |
| `I am on "/settings"`                  | `je suis sur "/settings"`                   | navigation                                   |
| `I type "Atlas" in "Project name"`     | `je saisis "Atlas" dans "Project name"`     | `setValue`                                   |
| `I choose "Private" in "Visibility"`   | `je choisis "Private" dans "Visibility"`    | `setValue`, by the item's label              |
| `I check "Weekly digest"`              | `je coche "Weekly digest"`                  | `setChecked(true)`                           |
| `I uncheck "Weekly digest"`            | `je décoche "Weekly digest"`                | `setChecked(false)`                          |
| `I press "Save"`                       | `j'appuie sur "Save"`                       | `press`                                      |
| `I press "Remove" on "Jane Doe"`       | `j'appuie sur "Remove" pour "Jane Doe"`     | `press` on the row, its button or menu item  |
| `I open "Notifications > Email"`       | `j'ouvre "Notifications > Email"`           | `open`                                       |
| `"Project name" is "Atlas"`            | `"Project name" vaut "Atlas"`               | `expect`: a value, an item label or row text |
| `"Weekly digest" is checked`           | `"Weekly digest" est coché`                 | `expect(true)`                               |
| `"Weekly digest" is not checked`       | `"Weekly digest" n'est pas coché`           | `expect(false)`                              |
| `"Save" is disabled` / `is enabled`    | `"Save" est désactivé` / `est activé`       | `snapshot().disabled`                        |
| `I see "Saved"` / `I don't see "Saved"` | `je vois "Saved"` / `je ne vois pas "Saved"` | page text, in both modes                     |

French works through Gherkin's `# language: fr`. See [`reglages.feature`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-settings/features/reglages.feature). `stepCatalog` exports every pattern, for documentation or to put in an agent's prompt.

## The example

[`examples/react-settings`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-settings) is UI SDK's benchmark screen in Vite and React: three tabs, 24 members with a menu on every row, a confirm dialog and an accordion of switches.

```sh
pnpm install
pnpm --filter react-settings exec playwright install chromium
pnpm test                          # builds the package, runs every feature in both modes
pnpm --filter react-settings gif   # records assets/red-to-green.gif
```

## Limits

- UI SDK is in beta. plainsteps is tested against `@ui-sdk/core@0.1.0-beta.20`.
- In beta.20, pressing a dialog's button by its text alone (`I press "Remove"`) makes the bridge press `undefined`. To work around it, plainsteps finds the open component that holds the button and names it in the call.
- In `real` mode, the bridge's lookup is copied with Playwright heuristics: `role="tab"` elements, `aria-expanded` triggers, and rows (`li`, `tr`, `role="row"`). It covers the components UI SDK renders, but it won't be identical on custom markup.
- `I see` reads the page's text in both modes, because plain text isn't a component.

## Credits

The example screen is adapted from UI SDK's agent benchmark (Apache 2.0, Vercel). See [NOTICE](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-settings/NOTICE). plainsteps isn't affiliated with Vercel.

MIT
