"use client"
import { createParts } from "@ui-sdk/react/primitive"
import { invite } from "../custom/invite"

const Parts = createParts(invite, { trigger: "button", content: "div", title: "h2", close: "button" })

function Example() {
  return (
    <Parts.Root>
      <Parts.Trigger className="button">Invite</Parts.Trigger>
      <Parts.Content className="popup">
        <Parts.Title>Invite a teammate</Parts.Title>
        <p>They get an email with a link.</p>
        <Parts.Close className="button">Done</Parts.Close>
      </Parts.Content>
    </Parts.Root>
  )
}

export { Example }
