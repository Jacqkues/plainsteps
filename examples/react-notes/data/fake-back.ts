// The back, faked in the page: Playwright answers the app's /api calls from what the scenario
// declared. Fast and self-contained; it runs on every change.

import type { Route } from "@playwright/test"
import { defineData, type DataContext } from "plainsteps"
import { noteTitle } from "./rows"

type Store = { notes: { id: string; title: string }[]; user?: string; next: number }
const store = (ctx: DataContext) => ctx.state as Store

export default defineData({
  async setup(ctx) {
    Object.assign(ctx.state, { notes: [], next: 1 } satisfies Store)
    // By path: a glob like "**/api/**" would also catch the app's own modules under src/api.
    await ctx.page.route((url) => url.pathname.startsWith("/api/"), (route) => answer(route, store(ctx)))
  },
  tables: {
    notes(rows, ctx) {
      const s = store(ctx)
      for (const row of rows) s.notes.push({ id: String(s.next++), title: noteTitle(row) })
    },
  },
  login(account, ctx) {
    store(ctx).user = account
  },
})

async function answer(route: Route, s: Store) {
  const url = new URL(route.request().url())
  const call = `${route.request().method()} ${url.pathname}`
  if (call === "GET /api/me") {
    return s.user ? route.fulfill({ json: { name: s.user } }) : route.fulfill({ status: 401, json: {} })
  }
  if (call === "GET /api/notes") {
    const q = url.searchParams.get("q")?.toLowerCase() ?? ""
    const found = s.notes.filter((n) => n.title.toLowerCase().includes(q))
    return route.fulfill({ json: { notes: found.slice(0, Number(url.searchParams.get("limit") ?? 10)), total: found.length } })
  }
  const archived = /^DELETE \/api\/notes\/([^/]+)$/.exec(call)
  if (archived) {
    s.notes = s.notes.filter((n) => n.id !== archived[1])
    return route.fulfill({ status: 204 })
  }
  // A call this fake doesn't know fails loudly, naming itself, rather than leaving the page waiting.
  return route.fulfill({ status: 501, json: { detail: `Fake back: no ${call}` } })
}
