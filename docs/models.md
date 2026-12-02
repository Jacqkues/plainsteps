# TLA+ models

plainsteps uses TLA+ models, checked by [everystate](https://github.com/mattzcarey/everystate), in two places: to check an app's rules and runs, and to check plainsteps itself.

## The expense app

[`examples/react-expenses`](../examples/react-expenses) is an expense app with a real policy behind it, in [`policy.ts`](../examples/react-expenses/src/policy.ts):

- meals are capped at 25 € per guest, and hotels have a cap per night that depends on the city;
- mileage is paid by kilometer, at a rate set by the car's fiscal power;
- foreign currencies are converted at the month's rate, and the 25 € receipt threshold is checked after conversion;
- an expense can't be dated in the future or more than 90 days back, and a meal on a weekend needs a justification;
- up to 50 € an expense is approved on its own, above that the manager approves it, and above 1,000 € finance approves it too;
- nobody approves their own expense, a rejection needs a reason, and finance pays only approved expenses.

[Its features](../examples/react-expenses/features) state those rules with the same universal steps, using `Scenario Outline` tables for the rates and caps. One scenario follows an expense from Léa's claim through Marc's approval to Sofia's payment. The suite has 34 hand-written scenarios, plus 12 generated from the model, and every one passes in both modes.

To check that the specs guard the rules and don't just replay the UI, break a rule in `policy.ts` and run the suite. Each of these mutations turned the suite red in both modes: a 30 € meal cap, the receipt threshold checked before conversion, managers allowed to approve their own expenses, the finance step skipped, and the 90-day limit off by one day.

## Check an app against its model

Specs show the paths someone thought of. A TLA+ model states the rules once and lets a model checker try every path. plainsteps works with [everystate](https://github.com/mattzcarey/everystate), a TLA+ model checker written in Rust that is compatible with TLC and needs no Java. It uses the model in three ways.

**1. Check the rules themselves.** [`spec/Expenses.tla`](../examples/react-expenses/spec/Expenses.tla) models the approval flow of the expense app, with the invariants the business wants: nobody approves or pays their own expense, two different people approve anything above 1,000 €, and every expense that waits has someone allowed to act on it. `everystate -workers auto spec/Expenses.tla` explores all 7.8 million reachable states in about 13 seconds.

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

**3. Generate scenarios from the model.** `simulate()` from `plainsteps/model` draws random behaviours of the spec, and [`scripts/model-features.ts`](../examples/react-expenses/scripts/model-features.ts) turns each one into Gherkin: the steps a person takes for each action, followed by the status the model expects. CI draws 12 new behaviours on every run, and the seed in the feature's title replays a run.

## How plainsteps checks itself

The hard part of plainsteps is that each step does the same thing in both modes. In bridge mode it goes through the agent bridge, and in real mode it goes through ARIA, the keyboard and the mouse. Hand-written scenarios only cover the sequences someone thought of, so plainsteps also tests itself against TLA+ models of UI SDK components.

[`examples/react-gallery/models`](../examples/react-gallery/models) holds small models of the dialog, the accordion, the tabs and the toggle group, at 15 to 25 lines each. Their actions are the driver's methods, called with the step's arguments: `Open("Share")` is `When I open "Share"`. For each model, [`scripts/model-features.ts`](../examples/react-gallery/scripts/model-features.ts) draws random behaviours with [everystate](https://github.com/mattzcarey/everystate). Each action becomes its When step, followed by the Then steps of the state the model expects. Each scenario runs in both modes, and after every step plainsteps reads the component from the bridge's snapshot and checks it against the model. The app needs nothing for this:

```ts
plainstepsModel: [
  { tag: "@model:Dialog", spec: "models/Dialog.tla", observe: { component: "dialog", vars: { open: "open" } } },
]
```

The first run found two bugs in plainsteps that the hand-written scenarios had hidden. A dialog is named by its trigger while it is closed and by its title while it is open, and the old gallery scenario worked around that without anyone noticing.

- **Bridge mode.** `"Share" is open` failed once the dialog was open. The driver now remembers every name a component had during the scenario.
- **Real mode.** The same check also failed, because a modal dialog hides its trigger from the accessibility tree. The driver now follows the trigger's `aria-controls` to the dialog.

CI draws new behaviours on every run, and the seed in each feature's title replays a run. Every other behaviour is tagged `@slow`, which gives panels the 400 ms transitions of a real app.

plainsteps also has a model of its own: [`packages/plainsteps/spec/RealStep.tla`](../packages/plainsteps/spec/RealStep.tla). It models how a When step and the following Then step run while the page animates. UI SDK keeps a leaving panel on screen with `data-ending-style` and may set that attribute a frame after React commits. The invariant is that a Then gives the verdict of the settled page: it never passes on a panel that is leaving. The model found two ways it could:

- **The bridge driver didn't wait for transitions.** On an animated page, `When I press "Password"` then `Then I see "Update your name"` passed even though the Account tab was leaving. This was reproduced in a browser three times out of three.
- **`settle()` could return before a transition began**, in either mode, because the attributes arrive a frame late.

Both drivers now run the same `settle()` after every action, and it waits for a frame first. The model passes only with both fixes. [`stale-screen.feature`](../examples/react-gallery/features/stale-screen.feature) keeps the cases as `@fail` scenarios, so the suite turns red if a stale Then ever passes again.
