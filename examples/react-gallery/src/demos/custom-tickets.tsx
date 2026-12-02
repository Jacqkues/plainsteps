"use client"
import { createParts } from "@ui-sdk/react/primitive"
import { tickets } from "../custom/tickets"

const Parts = createParts(tickets, { root: "div", less: "button", more: "button", count: "output" })

function Example() {
  return (
    <Parts.Root defaultCount={1} max={4} aria-label="Tickets" className="row">
      <Parts.Less aria-label="One ticket less" className="button">−</Parts.Less>
      <Parts.Count>{(state: { count: number }) => `${state.count} tickets`}</Parts.Count>
      <Parts.More aria-label="One ticket more" className="button">+</Parts.More>
    </Parts.Root>
  )
}

export { Example }
