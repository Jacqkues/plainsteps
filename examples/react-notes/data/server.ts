// The real back (here the dev server's, server/api.ts), through its test routes: what a spec
// runs against in a test environment. Each scenario is a tenant of its own, named by its marker,
// and its data goes away after it, whatever happened.

import { defineData, type DataContext } from "plainsteps"
import { noteTitle } from "./rows"

const tenant = (ctx: DataContext) => ({ "x-test-tenant": ctx.marker })

async function call(ctx: DataContext, method: "post" | "delete", path: string, data?: unknown) {
  const response = await ctx.request[method](path, { headers: tenant(ctx), data })
  if (!response.ok()) throw new Error(`${method.toUpperCase()} ${path}: ${response.status()} ${await response.text()}`)
  return response
}

export default defineData({
  async setup(ctx) {
    // Every call the page makes, too, goes to this scenario's tenant.
    await ctx.page.setExtraHTTPHeaders(tenant(ctx))
  },
  tables: {
    async notes(rows, ctx) {
      await call(ctx, "post", "/api/test/notes", rows.map((row) => ({ title: noteTitle(row) })))
    },
  },
  async login(account, ctx) {
    const { token } = (await (await call(ctx, "post", "/api/test/sessions", { name: account })).json()) as { token: string }
    await ctx.page.context().addCookies([{ name: "session", value: token, url: ctx.baseURL! }])
  },
  async cleanup(ctx) {
    await call(ctx, "delete", "/api/test/tenant")
  },
})
