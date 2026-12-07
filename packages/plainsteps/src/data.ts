import { randomUUID } from "node:crypto"
import { dirname, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import type { APIRequestContext, Page, TestInfo } from "@playwright/test"

/** One row of a Given table, by column. An empty cell is left out. */
export type Row = Record<string, string>

/** What an adapter gets for one scenario. */
export type DataContext = {
  page: Page
  request: APIRequestContext
  baseURL: string | undefined
  /**
   * Unique to this run of the scenario. Put it on everything the scenario creates, so you can
   * find it again and remove it, and so scenarios running side by side don't see each other's data.
   */
  marker: string
  testInfo: TestInfo
  /** Free for the adapter: what its hooks share during one scenario. */
  state: Record<string, unknown>
}

type Hook = (ctx: DataContext) => Promise<void> | void

/**
 * How an app puts a scenario's data in place. A spec says what there is, in Given tables; the
 * adapter says how it gets there: into a fake back, through a test route of the real one, in SQL.
 * One adapter per place the spec runs, picked in playwright.config.ts with `plainstepsData`.
 */
export type DataAdapter = {
  /** Before each scenario, before any of its steps: start from nothing, install routes. */
  setup?: Hook
  /**
   * "Given the <kind>:" with a table, by kind as the spec writes it ("conversations", "notes de
   * frais"). "Given 8 more <kind>" calls the same function with 8 rows holding only "#", 1 to 8:
   * the adapter makes up the rest.
   */
  tables: Record<string, (rows: Row[], ctx: DataContext) => Promise<void> | void>
  /** "Given I am signed in as <account>": open a session for that account in `ctx.page`. */
  login?: (account: string, ctx: DataContext) => Promise<void> | void
  /** After each scenario, passed or failed: remove what it made. */
  cleanup?: Hook
}

/** Types an adapter; it changes nothing. Export it as the default of a module, or pass it as is. */
export function defineData(adapter: DataAdapter): DataAdapter {
  return adapter
}

/** The data of one scenario: what its Given steps call, in the order the spec allows. */
export class ScenarioData {
  private loaded = false

  constructor(
    private readonly adapter: DataAdapter | undefined,
    readonly ctx: DataContext,
  ) {}

  async setup() {
    await this.adapter?.setup?.(this.ctx)
  }

  /** The page has been opened: data and sign-in can no longer change what it shows. */
  pageLoaded() {
    this.loaded = true
  }

  async table(kind: string, rows: Row[], step: string) {
    const fill = this.lookup(kind, step)
    await fill(rows, this.ctx)
  }

  async more(kind: string, count: number, step: string) {
    const fill = this.lookup(kind, step)
    await fill(Array.from({ length: count }, (_, i) => ({ "#": String(i + 1) })), this.ctx)
  }

  async login(account: string, step: string) {
    const adapter = this.ready(step)
    if (!adapter.login) throw new Error(`plainsteps: "${step}": the data adapter has no login(account, ctx).`)
    await adapter.login(account, this.ctx)
  }

  async cleanup() {
    await this.adapter?.cleanup?.(this.ctx)
  }

  private lookup(kind: string, step: string) {
    const tables = this.ready(step).tables
    const wanted = normalize(kind)
    const found = Object.entries(tables).find(([name]) => normalize(name) === wanted)
    if (!found) {
      const known = Object.keys(tables).map((k) => `"${k}"`).join(", ") || "none"
      throw new Error(`plainsteps: "${step}": the data adapter has no table "${kind}". Its tables: ${known}.`)
    }
    return found[1]
  }

  private ready(step: string): DataAdapter {
    if (!this.adapter) {
      throw new Error(
        `plainsteps: "${step}" needs a data adapter: set plainstepsData in playwright.config.ts, ` +
          `to a module whose default export is defineData({ ... }).`,
      )
    }
    if (this.loaded) {
      throw new Error(
        `plainsteps: "${step}" comes after the page was opened, which has already loaded its data. ` +
          `Put the scenario's data and sign-in before "I am on" / "je suis sur".`,
      )
    }
    return this.adapter
  }
}

const normalize = (kind: string) => kind.trim().toLowerCase().replace(/\s+/g, " ")

/** The adapter `plainstepsData` names: the adapter itself, or a module path from the config's folder. */
export async function loadAdapter(option: DataAdapter | string | undefined, testInfo: TestInfo) {
  if (option === undefined || typeof option === "object") return option
  const from = testInfo.config.configFile ? dirname(testInfo.config.configFile) : testInfo.config.rootDir
  const module = await import(pathToFileURL(resolve(from, option)).href)
  const adapter = module.default as DataAdapter | undefined
  if (!adapter?.tables) throw new Error(`plainsteps: ${option} must export default defineData({ tables: { ... } }).`)
  return adapter
}

export const newMarker = () => `ps-${randomUUID().slice(0, 8)}`

/** Turns a playwright-bdd DataTable into rows, without the empty cells. */
export function tableRows(table: { hashes(): Row[] }): Row[] {
  return table.hashes().map((row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value.trim() !== "")))
}
