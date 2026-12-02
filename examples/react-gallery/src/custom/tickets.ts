// A ticket counter: two buttons and a live count. Its actions are `add`, `remove` and `setCount`,
// and its state is `count`, none of which UI SDK's own components use.
import { createChange, definePrimitive, type ChangeDetails } from "@ui-sdk/core"

type TicketsOptions = {
  max?: number
  count?: number
  defaultCount?: number
  onCountChange?: (count: number, details: ChangeDetails<"press" | "agent">) => void
}

const tickets = definePrimitive({
  name: "tickets",
  options: { max: "number", count: "number", defaultCount: "number", onCountChange: "callback" },
  controlled: ["count"],
  state: (options: TicketsOptions) => ({ count: options.count ?? options.defaultCount ?? 0, max: options.max ?? 6 }),
  sync: (options) => ({ max: options.max ?? 6, ...(options.count === undefined ? {} : { count: options.count }) }),
  api: (context) => {
    const change = createChange(context)
    const set = (count: number, event?: Event) => {
      const { max } = context.store.get()
      if (!Number.isInteger(count) || count < 0 || count > max) throw new Error(`Between 0 and ${max} tickets.`)
      return change("count", count, { reason: "press", event })
    }
    return {
      setCount: (count: number) => set(count),
      add: (event?: Event) => set(Math.min(context.store.get().count + 1, context.store.get().max), event),
      remove: (event?: Event) => set(Math.max(context.store.get().count - 1, 0), event),
    }
  },
  slots: (slot) => ({
    root: slot({ role: "group" }),
    less: slot({
      role: "button",
      focus: "native",
      attrs: (state) => ({ type: "button", disabled: state.count === 0 ? "" : undefined }),
      press: ({ api }, event) => api.remove(event),
    }),
    more: slot({
      role: "button",
      focus: "native",
      attrs: (state) => ({ type: "button", disabled: state.count >= state.max ? "" : undefined }),
      press: ({ api }, event) => api.add(event),
    }),
    count: slot({ role: "status", state: (state) => ({ count: state.count }) }),
  }),
  agent: { actions: ["setCount", "add", "remove"] },
})

export { tickets, type TicketsOptions }
