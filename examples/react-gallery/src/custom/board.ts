// A sprint board. Each card's arrows take the card as their `value`, which keys the part: without it, UI SDK can't tell
// two arrows of the same slot apart, and a press moves the wrong card (real mode caught it).
// `moveCard` moves a card to a column; a person does it with each card's arrows.
import { createChange, definePrimitive } from "@ui-sdk/core"

// Columns go by the title a person reads, so a spec says "Done", as on screen.
const columns = ["To do", "Doing", "Done"] as const
type Column = (typeof columns)[number]
type Cards = Record<string, Column>

const board = definePrimitive({
  name: "board",
  options: { defaultCards: "value" },
  state: (options: { defaultCards?: Cards }) => ({ value: { ...(options.defaultCards ?? {}) } as Cards }),
  api: (context) => {
    const change = createChange(context)
    const cards = () => context.store.get().value
    const moveCard = (card: string, column: string, event?: Event) => {
      if (!(card in cards())) throw new Error(`No card "${card}". Cards: ${Object.keys(cards()).join(", ")}.`)
      if (!columns.includes(column as Column)) throw new Error(`No column "${column}". Columns: ${columns.join(", ")}.`)
      return change("value", { ...cards(), [card]: column as Column }, { reason: "press", event })
    }
    const step = (card: string, by: number, event?: Event) => {
      const at = columns.indexOf(cards()[card])
      const next = columns[Math.min(Math.max(at + by, 0), columns.length - 1)]
      return moveCard(card, next, event)
    }
    return { moveCard, step }
  },
  slots: (slot) => ({
    root: slot({ role: "group", state: (state) => ({ value: state.value }) }),
    left: slot<{ value: string }>({
      props: { value: "string" },
      role: "button",
      focus: "native",
      attrs: (state, part) => ({ type: "button", disabled: state.value[part.key] === "To do" ? "" : undefined }),
      press: ({ api, key }, event) => api.step(key, -1, event),
    }),
    right: slot<{ value: string }>({
      props: { value: "string" },
      role: "button",
      focus: "native",
      attrs: (state, part) => ({ type: "button", disabled: state.value[part.key] === "Done" ? "" : undefined }),
      press: ({ api, key }, event) => api.step(key, 1, event),
    }),
  }),
  agent: { actions: ["moveCard"] },
})

export { board, columns, type Cards, type Column }
