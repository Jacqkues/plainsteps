// An invite popover made from createPopup and the popover preset, as UI SDK's docs build it.
import { createPopup, definePrimitive, popupClose, popupContent, popupState, popupTitle, popupTrigger } from "@ui-sdk/core"
import { popoverPreset } from "@ui-sdk/core/popover"

const invite = definePrimitive({
  name: "invite",
  options: { defaultOpen: "boolean" },
  state: (options: { defaultOpen?: boolean }) => popupState(options),
  api: (context) => createPopup(context, { preset: popoverPreset }),
  slots: (slot) => ({
    trigger: popupTrigger(slot),
    content: popupContent(slot),
    title: popupTitle(slot),
    close: popupClose(slot),
  }),
})

export { invite }
