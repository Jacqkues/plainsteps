# Components

What plainsteps covers, how it drives components an app builds itself, and how the examples' specs were made readable.

## Every UI SDK component

[`examples/react-gallery`](../examples/react-gallery) puts one of UI SDK's own examples per component on a page of its own, and [its features](../examples/react-gallery/features) drive every one: **71 scenarios over 57 pages (54 components and 3 group variants). 70 run green through the bridge and 64 in a real browser.**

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

[`examples/react-gallery/src/custom`](../examples/react-gallery/src/custom) has four components built this way: a mood picker on roving focus, a ticket counter, a popover made with `createPopup`, and a sprint board. [`custom-components.feature`](../examples/react-gallery/features/custom-components.feature) drives them in both modes, and writing it found two bugs in those components that the bridge alone would have missed:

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

## Notes on the drivers

- From beta.20 to beta.24, pressing a dialog's button by its text alone (`I press "Remove"`) makes the bridge press `undefined`. plainsteps finds the open component that holds the button and names it in the call.
- In `real` mode, the bridge's behaviour is copied with Playwright and ARIA: roles and accessible names, `aria-expanded`, `aria-pressed`, `aria-valuenow`, arrow keys, the file chooser. A hover card's trigger has no ARIA state, so `is open` reads UI SDK's `data-open` there. Where no ARIA pattern fits, it goes through the component's parts, which needs the bridge.
- That search through a component's parts tries at most 40 gestures, and only the component's own parts. A change a person makes by dragging, or through a part rendered outside the component's element, isn't reachable that way yet.
- `I see` reads the page's text in both modes, because plain text isn't a component.
