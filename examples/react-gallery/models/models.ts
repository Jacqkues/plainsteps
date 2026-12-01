// The component models that check plainsteps itself. Each one names the gallery page it runs on,
// the component whose snapshot is the truth, and the Then steps a state should pass in both modes.
import type { Model } from "plainsteps/model"

type State = Record<string, unknown>
export type ComponentModel = Model & { tag: string; page: string; then: (state: State) => string[] }

const set = (v: unknown) => new Set(Array.isArray(v) ? (v as string[]) : [])
const sections = {
  shipping: "What are your shipping options?",
  returns: "What is your return policy?",
  support: "How can I reach support?",
}
const toggles = { bold: "Bold", italic: "Italic", underline: "Underline" }

export const models: ComponentModel[] = [
  {
    tag: "@model:Dialog",
    page: "/#dialog",
    spec: "models/Dialog.tla",
    observe: { component: "dialog", vars: { open: "open" } },
    then: (s) => [`"Share" is ${s.open ? "open" : "closed"}`],
  },
  {
    tag: "@model:Accordion",
    page: "/#accordion",
    spec: "models/Accordion.tla",
    observe: { component: "accordion", vars: { value: "value" } },
    then: (s) => Object.entries(sections).map(([v, label]) => `"${label}" is ${set(s.value).has(v) ? "open" : "closed"}`),
  },
  {
    tag: "@model:Tabs",
    page: "/#tabs",
    spec: "models/Tabs.tla",
    observe: { component: "Settings", vars: { value: "value" } },
    then: (s) => [`"Settings" is "${s.value === "password" ? "Password" : "Account"}"`],
  },
  {
    tag: "@model:ToggleGroup",
    page: "/#toggle-group",
    spec: "models/ToggleGroup.tla",
    observe: { component: "Text formatting", vars: { value: "value" } },
    then: (s) =>
      Object.entries(toggles).flatMap(([v, label]) =>
        set(s.value).has(v)
          ? [`"${label}" is pressed`, `"Text formatting" includes "${label}"`]
          : [`"${label}" is not pressed`, `"Text formatting" does not include "${label}"`],
      ),
  },
]
