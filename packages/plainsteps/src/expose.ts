// Browser side. Call once in your app, in test or dev builds, before or after mount.
import { createAgent } from "@ui-sdk/core/agent"

import { AGENT_GLOBAL } from "./constants.js"
export { AGENT_GLOBAL }

type Agent = ReturnType<typeof createAgent>

/** Creates the UI SDK agent bridge and exposes it as `window.__uiSdkAgent` for plainsteps. */
export function exposeAgent(options?: Parameters<typeof createAgent>[0]): Agent {
  const existing = (window as unknown as Record<string, Agent | undefined>)[AGENT_GLOBAL]
  if (existing) return existing
  const agent = createAgent(options)
  Object.assign(window, { [AGENT_GLOBAL]: agent })
  return agent
}
