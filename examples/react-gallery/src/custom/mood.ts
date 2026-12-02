// A mood picker built from Core behaviors: roving focus over radios. Its agent action is `pick`,
// not `setValue`, so plainsteps must read the component's own actions to drive it.
import { createChange, createRovingFocus, definePrimitive, type ChangeDetails } from "@ui-sdk/core"

type Mood = { value: string; label: string }
type MoodOptions = {
  items: Mood[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string, details: ChangeDetails<"item-press" | "list-navigation">) => void
}

const mood = definePrimitive({
  name: "mood",
  options: { items: "list", value: "value", defaultValue: "value", onValueChange: "callback" },
  controlled: ["value"],
  state: (options: MoodOptions) => ({
    items: options.items,
    value: (options.value ?? options.defaultValue ?? null) as string | null,
    focused: null as string | null,
  }),
  sync: (options) => ({ items: options.items, ...(options.value === undefined ? {} : { value: options.value }) }),
  api: (context) => {
    const change = createChange(context)
    const roving = createRovingFocus(context, {
      slot: "face",
      key: "focused",
      remember: false,
      preferred: (face) => face.key === context.store.get().value,
      claims: (state, face) => (state.value ? face.key === state.value : face.key === state.items[0]?.value),
      // A radio group moves with every arrow (APG): checkPattern caught it when this said "horizontal".
      orientation: () => "both",
      loop: () => true,
    })
    return {
      roving,
      items: () => context.store.get().items,
      pick: (value: string, event?: Event) => {
        if (!context.store.get().items.some((m) => m.value === value)) throw new Error(`No mood "${value}".`)
        return change("value", value, { reason: "item-press", event })
      },
      keydown(event: KeyboardEvent, el: HTMLElement) {
        const moved = roving.keydown(event, el)
        if (moved) change("value", moved.key, { reason: "list-navigation", event })
      },
    }
  },
  slots: (slot) => ({
    root: slot({ role: "radiogroup", keys: { none: "Each face handles the arrows." } }),
    face: slot<{ value: string }>({
      props: { value: "string" },
      role: "radio",
      focus: "roving",
      keys: ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"],
      attrs: (state, part) => ({
        type: "button",
        "aria-checked": String(part.key === state.value),
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      press: ({ api, key }, event) => api.pick(key, event),
      on: { keydown: (event, { el, api }) => el && api.keydown(event, el) },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: { actions: ["pick"], closed: true, items: (api) => api.items() },
})

export { mood, type Mood, type MoodOptions }
