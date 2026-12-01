// Node side: plainsteps and a TLA+ model, checked with everystate (https://github.com/mattzcarey/everystate).
import { spawnSync } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"

export type Model = {
  /** Path to the root .tla module. Other .tla files next to it are loaded too. */
  spec: string
  /** Path to the .cfg. Default: the spec's path with .cfg. */
  config?: string
  /** Steps of the model the app doesn't record, allowed before each observation (default 0). */
  hidden?: number
}

export type Observation = { action?: string; params?: unknown; state?: Record<string, unknown> }

const require = createRequire(import.meta.url)

function sources(model: Model) {
  const spec = resolve(model.spec)
  const dir = dirname(spec)
  const modules: Record<string, string> = {}
  for (const file of readdirSync(dir)) if (file.endsWith(".tla")) modules[file.slice(0, -4)] = readFileSync(join(dir, file), "utf8")
  const config = readFileSync(model.config ? resolve(model.config) : spec.replace(/\.tla$/, ".cfg"), "utf8")
  return { root: basename(spec, ".tla"), modules, config }
}

async function everystate(): Promise<typeof import("everystate")> {
  try {
    return await import(require.resolve("everystate", { paths: [process.cwd()] }))
  } catch {
    throw new Error("plainsteps: plainstepsModel needs everystate. Install it: pnpm add -D everystate")
  }
}

/**
 * Checks that a recorded run is a behaviour of the spec. Returns null when it is, or a report that
 * names the step the spec does not allow, what it expected, and what it allowed there.
 */
export async function conformance(model: Model, trace: Observation[]): Promise<string | null> {
  if (!trace.length) return null
  const { conform } = await everystate()
  const result = conform({ ...sources(model), trace: trace as never, hidden: model.hidden ?? 0 })
  if (result.status === "conforms") return null
  const lines = [`The run is not a behaviour of ${basename(model.spec)} (${result.status}).`]
  if (result.message) lines.push(result.message)
  if (result.name) lines.push(`Invariant ${result.name} is violated by the run.`)
  if (result.failed) {
    const { action, params } = result.failed.observation
    lines.push(`Step ${result.failed.index} of the run: ${action ?? "a state"}${params ? ` ${JSON.stringify(params)}` : ""}`)
  }
  for (const near of (result.nearest ?? []).slice(0, 3)) {
    lines.push(`Closest step the spec allows, ${near.action}:`)
    for (const d of near.differs)
      for (const [path, expected, observed] of differences(d.expected, d.observed, d.var))
        lines.push(`  ${path} is ${JSON.stringify(expected)} in the spec, ${JSON.stringify(observed)} in the app`)
  }
  if (result.enabled?.length) {
    const actions = [...new Set(result.enabled.map((e) => e.action))]
    lines.push(`The spec allows here: ${actions.slice(0, 8).join(", ")}${actions.length > 8 ? ", …" : ""}`)
  }
  return lines.join("\n")
}

/** The innermost places where two JSON values differ: `exp[1].approvals`, not the whole variable. */
function differences(expected: unknown, observed: unknown, path: string): [string, unknown, unknown][] {
  const same = JSON.stringify(expected) === JSON.stringify(observed)
  if (same) return []
  const nested = (v: unknown) => v !== null && typeof v === "object"
  const sets = Array.isArray(expected) && Array.isArray(observed) && expected.length !== observed.length
  if (!nested(expected) || !nested(observed) || sets) return [[path, expected, observed]]
  const a = expected as Record<string, unknown>, b = observed as Record<string, unknown>
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]
  const label = (k: string) => (Array.isArray(expected) ? `${path}[${Number(k) + 1}]` : `${path}.${k}`)
  return keys.flatMap((k) => differences(a[k], b[k], label(k)))
}

export type SimulatedStep = { action: string; args: (string | number)[]; state: string }

/** Random behaviours of the spec, each a list of actions with their arguments and the TLA+ state after. */
export function simulate(model: Model & { traces: number; depth?: number; seed?: number }): SimulatedStep[][] {
  // The package exports only its WebAssembly entry, wasm/everystate.mjs; the CLI sits next to it.
  const bin = join(dirname(require.resolve("everystate", { paths: [process.cwd()] })), "..", "bin", "everystate.mjs")
  const dir = mkdtempSync(join(tmpdir(), "plainsteps-"))
  try {
    const args = [bin, "-simulate", `num=${model.traces},file=${join(dir, "t")}`, "-depth", String(model.depth ?? 8), "-seed", String(model.seed ?? 1), "-deadlock"]
    if (model.config) args.push("-config", resolve(model.config))
    args.push(resolve(model.spec))
    const run = spawnSync(process.execPath, args, { encoding: "utf8" })
    if (run.status !== 0) throw new Error(`everystate simulation failed (exit ${run.status}):\n${run.stdout}\n${run.stderr}`)
    return readdirSync(dir)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((file) => parseTrace(readFileSync(join(dir, file), "utf8")))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Reads a TLC trace module: `\* <Approve("marc",4) line …>` then `STATE_n == …`, for every step after Init. */
function parseTrace(text: string): SimulatedStep[] {
  const steps: SimulatedStep[] = []
  const blocks = text.split(/^\\\* </m).slice(1)
  for (const block of blocks) {
    const head = /^(\w+)(?:\((.*?)\))? line/.exec(block)
    if (!head || head[1] === "Init" || head[1] === "Initial") continue
    const args = head[2] ? JSON.parse(`[${head[2]}]`) : []
    steps.push({ action: head[1], args, state: block.slice(block.indexOf("==") + 2) })
  }
  return steps
}
