# plainsteps

**One Gherkin step library for every [UI SDK](https://github.com/vercel-labs/ui) component.** Every one of the 54 components in UI SDK's examples is covered. Write the spec in plain words and name components by their label. The same `.feature` runs twice: once through UI SDK's agent bridge, the way an AI agent sees your UI, and once in a real browser, the way a person uses it.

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

Each UI SDK primitive declares which of its API methods an agent may call: `slider: { actions: ["setValue"] }`, `tree: { actions: ["expand", "collapse", "setChecked", …] }`. The agent bridge (`createAgent()`) reads those declarations and describes every component by **label, state and actions**, and `act()` calls them by name: `act({ steps: [{ ref: "Project name", action: "setValue", args: ["Atlas"] }] })`.

plainsteps doesn't reimplement any component. It maps plain sentences onto those declared actions, so one vocabulary covers every component, and it fills the bridge's gaps where a spec needs it (an item's label for its value, a toggle's pressed state, a list's value read as labels).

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

Write a component's name as its label. When two components share a label, put the place first: `"Email > Deploy failures"` or `"Notifications > Email > Weekly digest"`. A place can be a tab, a section or any labelled region. Every step also has a French version, through Gherkin's `# language: fr`. `steps` exports them all, for documentation or to put in an agent's prompt.

| Step                                                         | Français                                              | Through the bridge                                |
| ------------------------------------------------------------ | ----------------------------------------------------- | ------------------------------------------------- |
| `I am on "/settings"`                                        | `je suis sur "/settings"`                             | navigation                                        |
| `I type "Atlas" in "Project name"`                           | `je saisis "Atlas" dans "Project name"`               | `setValue`, or `setQuery` in a list's search box  |
| `I set "Volume" to "40"`                                     | `je règle "Volume" sur "40"`                          | `setValue`: numbers, dates, times, colors; a split's first panel |
| `I choose "Private" in "Visibility"`                         | `je choisis "Private" dans "Visibility"`              | `setValue`, by the item's label                   |
| `I also choose "Billing" in "Email me about"`                | `je choisis aussi … dans …`                           | `setValue` with one more item                     |
| `I choose these in "Email me about":` + a table              | `je choisis ceux-ci dans … :`                         | `setValue` with a list                            |
| `I set the page of "Pagination" to "4"`                      | `je règle la page de … sur …`                         | `setPage`, `setMonth`, `setLayout`, `setQuery`…   |
| `I clear "Search"`                                           | `je vide …`                                           | `clear`                                           |
| `I insert "hello" in "Message"`                              | `j'insère … dans …`                                   | `insert`                                          |
| `I attach "report.pdf" to "Receipt"`                         | `je joins … à …`                                      | `addFiles`, by the button or the file list's name |
| `I remove the file "report.pdf" from "Browse Files"`         | `je retire le fichier … de …`                         | `removeFile`                                      |
| `I check "Weekly digest"` / `I uncheck …`                    | `je coche …` / `je décoche …`                         | `setChecked`                                      |
| `I check "Olives" in "Toppings"` / `I uncheck … in …`        | `je coche … dans …`                                   | the group's or tree's `setValue` / `setChecked`   |
| `I check all in …` / `I uncheck all in …`                    | `je coche tout dans …`                                | `setAll`, `selectAll`, `clear`                    |
| `I expand "src" in "Files"` / `I collapse … in …`            | `je déplie … dans …` / `je replie … dans …`           | `expand`, `collapse`                              |
| `I expand all in …` / `I collapse all in …`                  | `je déplie tout dans …`                               | `expandAll`, `openAll`, `collapseAll`             |
| `I press "Save"`                                             | `j'appuie sur "Save"`                                 | `press`, `setPressed` on a toggle, or a part's one toggle action, like `toggleVisible` for "Show password" |
| `I press "Remove" on "Jane Doe"`                             | `j'appuie sur "Remove" pour "Jane Doe"`               | `press` on a row's button or a menu's item        |
| `I open "Notifications > Email"` / `I close …`               | `j'ouvre …` / `je ferme …`                            | `open`, `close`, `setOpen`                        |
| `I go to the next page of "Pagination"`                      | `je vais à la page suivante de …`                     | `next`, `previous`, `first`, `last`               |
| `I move "Fix login" to "Done" in "Sprint board"`              | `je déplace … vers … dans …`                          | the move action it declares, like `moveCard`      |
| `I increase "Quantity"` / `I decrease …`                     | `j'augmente …` / `je diminue …`                       | `increment`, `decrement`, or `add`, `remove`      |
| `I play "Featured"` / `I pause …`                            | `je lance …` / `je mets en pause …`                   | `play`, `pause`                                   |
| `I call "rotate" on "Photo"` (`with "90"`, `with "a" and "b"`) | `j'appelle … sur …` (`avec …`, `avec … et …`)      | any action the component declares                 |
| `"Project name" is "Atlas"`                                  | `"Project name" vaut "Atlas"`                         | `expect`, then items' labels for lists            |
| `"Website" is empty` / `is not empty`                        | `… est vide` / `n'est pas vide`                       | no text, choice or file; a filled secret isn't empty |
| `"Featured" is playing` / `is not playing`                   | `… est en lecture` / `n'est pas en lecture`           | any true-or-false state in `snapshot()`           |
| `"Toppings" includes "Olives"` / `does not include`          | `… contient …` / `ne contient pas …`                  | the value list, by value or label                 |
| `"Weekly digest" is checked` / `is not checked`              | `… est coché` / `n'est pas coché`                     | `expect(true)` / `expect(false)`                  |
| `"Bold" is pressed` / `is not pressed`                       | `… est enfoncé`                                       | `snapshot().pressed`                              |
| `"Share" is open` / `is closed`                              | `… est ouvert` / `est fermé`                          | `open`, or the section in its accordion's value   |
| `"src" is expanded in "Files"` / `is collapsed in`           | `… est déplié dans …`                                 | `snapshot().expanded`                             |
| `the page of "Pagination" is "2"`                            | `la page de … vaut …`                                 | any state key in `snapshot()`                     |
| `"Save" is disabled` / `is enabled`                          | `… est désactivé` / `est activé`                      | `snapshot().disabled`                             |
| `"Mood" follows the "radio group" pattern`                   | `"Mood" suit le modèle "radio group"`                 | UI SDK's `checkPattern`, in both modes            |
| `I see "Saved"` / `I don't see "Saved"`                      | `je vois …` / `je ne vois pas …`                      | page text, in both modes                          |

## Every UI SDK component

[`examples/react-gallery`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-gallery) puts one of UI SDK's own examples per component on a page of its own, and [its features](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-gallery/features) drive every one: **71 scenarios over 57 pages (54 components and 3 group variants). 70 run green through the bridge and 64 in a real browser.**

| Component                                                    | Bridge | Real browser                                     |
| ------------------------------------------------------------ | :----: | ------------------------------------------------ |
| Input, Field, Textarea, Password Input                       |   ✓    | ✓ typing, show/hide                              |
| Slider, Number Input, Rating, Meter, Progress                |   ✓    | ✓ arrow keys, radios, `aria-valuenow`            |
| Date Input, Time Input, Date Picker, Calendar, Color Picker  |   ✓    | ✓ segments typed, day cells clicked; months: bridge |
| Select, Combobox, Autocomplete, Radio, Segmented Control     |   ✓    | ✓                                                |
| Listbox, Command                                             |   ✓    | ✓ click, Cmd+click, Cmd+A                        |
| Checkbox, Checkbox Group, Switch, Toggle, Toggle Group, Toolbar |  ✓   | ✓                                                |
| Tabs, Accordion, Collapsible, Navigation Menu, Pagination, Carousel | ✓ | ✓ carousel autoplay: bridge                      |
| Dialog, Alert Dialog, Popover, Drawer, Menu, Menubar, Hover Card, Tooltip | ✓ | ✓ drawer snap points: bridge                 |
| Tree, Waterfall                                              |   ✓    | ✓ arrow keys                                     |
| File Input, Token Input, Resizable                           |   ✓    | ✓ file chooser, typing, handle keys              |
| Trigger Menu, OTP Input (redacted), Image Cropper            |   ✓    | bridge only                                      |
| Avatar, Button, Label, Separator, Scroll Area, Timeline, Progress | ✓   | ✓ read with `I see` or a value                   |
| Toast                                                        |   —    | ✓ (the demo's trigger is a plain `<button>`)     |

Tag a scenario `@bridge` when it uses a step with no person-level equivalent, and leave it out of the `real` project with `grepInvert: /@bridge/`. A step that has none says so when it runs.

The other way round, tag it `@real` when a person can do it but the bridge can't see the markup, and leave it out of the `bridge` project. The gallery has one: the toast demo opens its toast from a plain `<button>`, which isn't a UI SDK component, so the bridge answers `No component "Create Event" on the page`. Running both modes is how you find these.

## Your own components

UI SDK is a library of behaviors: an app builds its own components with `definePrimitive`, from the same roving focus, selection and popups as UI SDK's. plainsteps doesn't keep a list of components. It reads what each one declares, so a component the app made works with the same steps.

- **Through the bridge**, a step takes the action the component declares for it. `I choose "Tired" in "Mood"` calls `setValue` on UI SDK's components and `pick` on a mood picker whose `agent` key lists only `pick`. `I increase "Tickets"` calls `increment`, or `add` on a counter that names it so. `I move "Fix login" to "Done" in "Sprint board"` calls a board's `moveCard`. Any other action goes through `I call`, and the state a component reports through `the count of "Tickets" is "3"`.
- **In a real browser**, plainsteps finds the component's element with UI SDK's `elementOf`, then reaches the state the step asks for through the parts a person uses: the buttons and radios its slots declare with `press`, the sliders and lists that move with `keys`. After each click or key it reads the component's state in the bridge's snapshot. It is a small search on the real page: it remembers where each gesture led, prefers parts named like the step's words, and goes back through known moves to try another. For an action no ARIA pattern describes, like a board's `moveCard`, plainsteps runs the action once through the bridge to learn what it changes, puts that back, and then makes the same change by hand.
- **`"Mood" follows the "radio group" pattern`** runs UI SDK's `checkPattern` on the component: roles, names, states, one tab stop, and the pattern's keys. It loads `@ui-sdk/core/testing` only when the step runs.

[`examples/react-gallery/src/custom`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-gallery/src/custom) has four components built this way: a mood picker on roving focus, a ticket counter, a popover made with `createPopup`, and a sprint board. [`custom-components.feature`](https://github.com/Jacqkues/plainsteps/blob/main/examples/react-gallery/features/custom-components.feature) drives them in both modes, and writing it found two bugs in those components that the bridge alone would have missed:

- **The board moved the wrong card.** Its arrows didn't take the card as their `value`, so UI SDK couldn't tell two arrows of the same slot apart, and clicking "Move Fix login right" moved "Write docs". `moveCard` through the bridge was right, so only the real browser, going through the buttons, saw it.
- **The mood picker ignored Up and Down.** `checkPattern` reported that the radio group's arrows only went left and right, where the APG pattern moves with all four.

The real browser needs the app to call `exposeAgent()` from `plainsteps/expose`, which also hands over `elementOf`.

## Specs a person can read

A step says what a person does or sees, in the words on the screen: `I press "Show password"` and `"Password" is visible`, not the state behind them. The examples were reviewed for steps that read like code, and these were rewritten:

| Before | After |
| --- | --- |
| `I call "moveCard" on "Sprint board" with "Fix login" and "done"` | `I move "Fix login" to "Done" in "Sprint board"` |
| `I set the visible of "Password" to "true"` | `I press "Show password"`, then `"Password" is visible` |
| `I set the query of "Search commands" to "calc"` | `I type "calc" in "Search commands"`, then `I see "Calculator"` |
| `the playing of "Featured" is "true"` | `"Featured" is playing` |
| `the layout of "Resize editor" is "30, 70"` | `"Resize editor" is "30"`, its handle's position |
| `the value of "Verification code" is "[redacted]"` | `"Verification code" is not empty` |
| `Then "Website" is ""` | `Then "Website" is empty` |
| `I set "October 2026" to …`, a calendar named by its month | `I set "Meeting day" to …`, after giving it a label |
| `I attach "receipt.pdf" to "Attach receipt"` | `I attach "receipt.pdf" to "Receipt"` |
| `Scenario: Dialog, behaviour 1: Open(Share), Press(Done)` | `Scenario: Dialog 1: open "Share", press "Done"` |
| `Given I am on "/?slow#dialog"` | a `@slow` tag on the scenario |

When a spec can only be written with `I call`, the screen usually lacks a control. The gallery keeps three such scenarios, tagged `@bridge` with a comment: UI SDK's carousel example has no play button, its image cropper no rotate or zoom button, and a drawer's snap points need a drag.

## The example

[`examples/react-settings`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-settings) is UI SDK's benchmark screen in Vite and React: three tabs, 24 members with a menu on every row, a confirm dialog and an accordion of switches.

```sh
pnpm install
pnpm --filter react-settings exec playwright install chromium
pnpm test                          # builds the package, runs every feature in both modes
pnpm --filter react-settings gif   # records assets/red-to-green.gif
```

## Business rules, not just widgets

[`examples/react-expenses`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-expenses) is an expense app with a real policy behind it, in [`policy.ts`](https://github.com/Jacqkues/plainsteps/blob/main/examples/react-expenses/src/policy.ts):

- meals are capped at 25 € per guest, and hotels have a cap per night that depends on the city;
- mileage is paid by kilometer, at a rate set by the car's fiscal power;
- foreign currencies are converted at the month's rate, and the 25 € receipt threshold is checked after conversion;
- an expense can't be dated in the future or more than 90 days back, and a meal on a weekend needs a justification;
- up to 50 € an expense is approved on its own, above that the manager approves it, and above 1,000 € finance approves it too;
- nobody approves their own expense, a rejection needs a reason, and finance pays only approved expenses.

[Its features](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-expenses/features) state those rules with the same universal steps, using `Scenario Outline` tables for the rates and caps. One scenario follows an expense from Léa's claim through Marc's approval to Sofia's payment. The suite has 34 hand-written scenarios, plus 12 generated from the model, and every one passes in both modes.

To check that the specs guard the rules and don't just replay the UI, break a rule in `policy.ts` and run the suite. Each of these mutations turned the suite red in both modes: a 30 € meal cap, the receipt threshold checked before conversion, managers allowed to approve their own expenses, the finance step skipped, and the 90-day limit off by one day.

## How plainsteps checks itself

The hard part of plainsteps is that each step does the same thing in both modes. In bridge mode it goes through the agent bridge, and in real mode it goes through ARIA, the keyboard and the mouse. Hand-written scenarios only cover the sequences someone thought of, so plainsteps also tests itself against TLA+ models of UI SDK components.

[`examples/react-gallery/models`](https://github.com/Jacqkues/plainsteps/tree/main/examples/react-gallery/models) holds small models of the dialog, the accordion, the tabs and the toggle group, at 15 to 25 lines each. Their actions are the driver's methods, called with the step's arguments: `Open("Share")` is `When I open "Share"`. For each model, [`scripts/model-features.ts`](https://github.com/Jacqkues/plainsteps/blob/main/examples/react-gallery/scripts/model-features.ts) draws random behaviours with [everystate](https://github.com/mattzcarey/everystate). Each action becomes its When step, followed by the Then steps of the state the model expects. Each scenario runs in both modes, and after every step plainsteps reads the component from the bridge's snapshot and checks it against the model. The app needs nothing for this:

```ts
plainstepsModel: [
  { tag: "@model:Dialog", spec: "models/Dialog.tla", observe: { component: "dialog", vars: { open: "open" } } },
]
```

The first run found two bugs in plainsteps that the hand-written scenarios had hidden. A dialog is named by its trigger while it is closed and by its title while it is open, and the old gallery scenario worked around that without anyone noticing.

- **Bridge mode.** `"Share" is open` failed once the dialog was open. The driver now remembers every name a component had during the scenario.
- **Real mode.** The same check also failed, because a modal dialog hides its trigger from the accessibility tree. The driver now follows the trigger's `aria-controls` to the dialog.

CI draws new behaviours on every run, and the seed in each feature's title replays a run. Every other behaviour is tagged `@slow`, which gives panels the 400 ms transitions of a real app.

plainsteps also has a model of its own: [`packages/plainsteps/spec/RealStep.tla`](https://github.com/Jacqkues/plainsteps/blob/main/packages/plainsteps/spec/RealStep.tla). It models how a When step and the following Then step run while the page animates. UI SDK keeps a leaving panel on screen with `data-ending-style` and may set that attribute a frame after React commits. The invariant is that a Then gives the verdict of the settled page: it never passes on a panel that is leaving. The model found two ways it could:

- **The bridge driver didn't wait for transitions.** On an animated page, `When I press "Password"` then `Then I see "Update your name"` passed even though the Account tab was leaving. This was reproduced in a browser three times out of three.
- **`settle()` could return before a transition began**, in either mode, because the attributes arrive a frame late.

Both drivers now run the same `settle()` after every action, and it waits for a frame first. The model passes only with both fixes. [`stale-screen.feature`](https://github.com/Jacqkues/plainsteps/blob/main/examples/react-gallery/features/stale-screen.feature) keeps the cases as `@fail` scenarios, so the suite turns red if a stale Then ever passes again.

## Check the app against a TLA+ model

Specs show the paths someone thought of. A TLA+ model states the rules once and lets a model checker try every path. plainsteps works with [everystate](https://github.com/mattzcarey/everystate), a TLA+ model checker written in Rust that is compatible with TLC and needs no Java. It uses the model in three ways.

**1. Check the rules themselves.** [`spec/Expenses.tla`](https://github.com/Jacqkues/plainsteps/blob/main/examples/react-expenses/spec/Expenses.tla) models the approval flow of the expense app, with the invariants the business wants: nobody approves or pays their own expense, two different people approve anything above 1,000 €, and every expense that waits has someone allowed to act on it. `everystate -workers auto spec/Expenses.tla` explores all 7.8 million reachable states in about 13 seconds.

The first version of the app had two bugs that its 31 hand-written scenarios missed, and the check found both:

- **Stuck forever.** When Sofia, from finance, claimed more than 1,000 €, Marc approved it and the expense then waited for finance, which is Sofia, who can't approve her own expense.
- **One person approving twice.** When Marc claimed more than 1,000 €, Sofia approved it as his manager and then again as finance.

The fix adds the CFO, Nadia, as the second approver in those cases, and three scenarios now pin it.

**2. Check every scenario's run against the model.** The app records each step of the model where it takes it, in dev builds:

```ts
import { observe } from "plainsteps/expose"

observe("Approve", { p: me, i: expense.id }, { exp: modelState(expenses) })
```

Set `plainstepsModel` in the Playwright config:

```ts
use: { plainstepsModel: { spec: "spec/Expenses.tla" } }
```

After each scenario, in both modes, plainsteps checks that the recorded run is a behaviour of the spec, using everystate's `conform`. A scenario whose UI checks pass can still fail on what the model says, and the report gives the exact field:

```
The run is not a behaviour of Expenses.tla (mismatch).
Step 2 of the run: Approve {"p":"marc","i":1}
Closest step the spec allows, Approve("marc",1):
  exp[1].approvals is ["marc"] in the spec, [] in the app
```

**3. Generate scenarios from the model.** `simulate()` from `plainsteps/model` draws random behaviours of the spec, and [`scripts/model-features.ts`](https://github.com/Jacqkues/plainsteps/blob/main/examples/react-expenses/scripts/model-features.ts) turns each one into Gherkin: the steps a person takes for each action, followed by the status the model expects. CI draws 12 new behaviours on every run, and the seed in the feature's title replays a run.

## Limits

- UI SDK is in beta. plainsteps is tested against `@ui-sdk/core@0.1.0-beta.20`.
- In beta.20, pressing a dialog's button by its text alone (`I press "Remove"`) makes the bridge press `undefined`. To work around it, plainsteps finds the open component that holds the button and names it in the call.
- In `real` mode, the bridge's behaviour is copied with Playwright and ARIA: roles and accessible names, `aria-expanded`, `aria-pressed`, `aria-valuenow`, arrow keys, the file chooser. A hover card's trigger has no ARIA state, so `is open` reads UI SDK's `data-open` there. Where no ARIA pattern fits, it goes through the component's parts, which needs the bridge.
- That search through a component's parts tries at most 40 gestures, and only the component's own parts. A change a person makes by dragging, or through a part rendered outside the component's element, isn't reachable that way yet: tag the scenario `@bridge`. A state no ARIA attribute shows, like a counter's count, is read from the bridge in both modes.
- `I see` reads the page's text in both modes, because plain text isn't a component.

## Credits

The settings screen is adapted from UI SDK's agent benchmark, and the gallery copies UI SDK's component examples (Apache 2.0, Vercel). See each example's NOTICE. plainsteps isn't affiliated with Vercel.

MIT
