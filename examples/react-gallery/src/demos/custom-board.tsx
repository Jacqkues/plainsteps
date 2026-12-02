"use client"
import { createParts } from "@ui-sdk/react/primitive"
import { board, columns, type Cards } from "../custom/board"

const Parts = createParts(board, { root: "div", left: "button", right: "button" })
const start: Cards = { "Fix login": "todo", "Write docs": "doing" }
const titles = { todo: "To do", doing: "Doing", done: "Done" }

function Example() {
  return (
    <Parts.Root defaultCards={start} aria-label="Sprint board" className="row">
      {(state: { value: Cards }) =>
        columns.map((column) => (
          <section key={column} aria-label={titles[column]} className="screen">
            <h2>{titles[column]}</h2>
            <ul className="list">
              {Object.entries(state.value)
                .filter(([, at]) => at === column)
                .map(([card]) => (
                  <li key={card} className="row">
                    <Parts.Left value={card} aria-label={`Move ${card} left`} className="button">←</Parts.Left>
                    <span>{card}</span>
                    <Parts.Right value={card} aria-label={`Move ${card} right`} className="button">→</Parts.Right>
                  </li>
                ))}
            </ul>
          </section>
        ))
      }
    </Parts.Root>
  )
}

export { Example }
