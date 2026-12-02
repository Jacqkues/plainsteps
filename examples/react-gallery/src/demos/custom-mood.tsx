"use client"
// A component made in the app with definePrimitive, not one of UI SDK's.
import { createParts } from "@ui-sdk/react/primitive"
import * as React from "react"
import { mood, type Mood } from "../custom/mood"

const Parts = createParts(mood, { root: "div", face: "button" })
const moods: Mood[] = [
  { value: "happy", label: "Happy" },
  { value: "calm", label: "Calm" },
  { value: "tired", label: "Tired" },
]

function Example() {
  const [value, setValue] = React.useState<string | null>("calm")
  return (
    <>
      <Parts.Root items={moods} value={value} onValueChange={setValue} aria-label="Mood" className="row">
        {moods.map((m) => (
          <Parts.Face key={m.value} value={m.value} aria-label={m.label} className="button">
            {m.label}
          </Parts.Face>
        ))}
      </Parts.Root>
      <p>Today you feel {moods.find((m) => m.value === value)?.label.toLowerCase() ?? "nothing"}.</p>
    </>
  )
}

export { Example }
