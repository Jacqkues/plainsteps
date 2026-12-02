// Browser side. Call once in your app, in test or dev builds, before or after mount.
import { createAgent } from "@ui-sdk/core/agent"
import { elementOf } from "@ui-sdk/core/observe"

import { AGENT_GLOBAL, ELEMENT_GLOBAL, PATTERN_GLOBAL } from "./constants.js"
export { AGENT_GLOBAL }

type Agent = ReturnType<typeof createAgent>

/** Creates the UI SDK agent bridge and exposes it as `window.__uiSdkAgent` for plainsteps. */
export function exposeAgent(options?: Parameters<typeof createAgent>[0]): Agent {
  const existing = (window as unknown as Record<string, Agent | undefined>)[AGENT_GLOBAL]
  if (existing) return existing
  const agent = createAgent(options)
  // The testing kit loads on the first "follows the … pattern" step, so the app doesn't carry it.
  const checkPattern = async (root: Element, pattern: string) =>
    (await import("@ui-sdk/core/testing")).checkPattern(root, pattern as never)
  Object.assign(window, { [AGENT_GLOBAL]: agent, [ELEMENT_GLOBAL]: elementOf, [PATTERN_GLOBAL]: checkPattern })
  return agent
}

import { TRACE_GLOBAL } from "./constants.js"

/**
 * Records one step of your TLA+ model, where the app takes it: the action's name and arguments,
 * and the model's variables after it, in the model's names. Call it with `action` null once, with
 * the initial state. With `plainstepsModel` set, plainsteps checks every scenario's run against
 * the spec. Record only in test or dev builds.
 */
export function observe(action: string | null, params: Record<string, unknown> | unknown[] | undefined, state: Record<string, unknown>) {
  const w = window as unknown as Record<string, unknown[] | undefined>
  const trace = (w[TRACE_GLOBAL] ??= [])
  trace.push(JSON.parse(JSON.stringify({ action: action ?? undefined, params, state })))
}
