// The app's back, served by the dev server: notes and a signed-in user, in memory.
// Like a real back in a test environment, it has test routes (/api/test/…) to put data in place
// and take it away, and it keeps each tenant's data apart: a scenario is a tenant of its own
// (the x-test-tenant header, its plainsteps marker), so scenarios run side by side.

import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"

type Note = { id: string; title: string }
type Tenant = { notes: Note[]; sessions: Map<string, string>; next: number }

const tenants = new Map<string, Tenant>()
const tenant = (name: string) => {
  if (!tenants.has(name)) tenants.set(name, { notes: [], sessions: new Map(), next: 1 })
  return tenants.get(name)!
}

// What `pnpm dev` shows.
for (const title of ["Groceries", "Book the dentist", "Ideas for the talk"]) addNote(tenant("default"), title)

function addNote(t: Tenant, title: string) {
  t.notes.push({ id: String(t.next++), title })
}

async function body(req: IncomingMessage): Promise<any> {
  let text = ""
  for await (const chunk of req) text += chunk
  return text ? JSON.parse(text) : undefined
}

function send(res: ServerResponse, status: number, json?: unknown) {
  res.statusCode = status
  res.setHeader("content-type", "application/json")
  res.end(json === undefined ? "" : JSON.stringify(json))
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url!, "http://localhost")
  const name = (req.headers["x-test-tenant"] as string | undefined) ?? "default"
  const t = tenant(name)
  const route = `${req.method} ${url.pathname}`

  if (route === "GET /api/me") {
    const token = /(?:^|; )session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1]
    const user = token && t.sessions.get(token)
    return user ? send(res, 200, { name: user }) : send(res, 401, { detail: "Not signed in" })
  }
  if (route === "GET /api/notes") {
    const q = url.searchParams.get("q")?.toLowerCase() ?? ""
    const limit = Number(url.searchParams.get("limit") ?? 10)
    const found = t.notes.filter((n) => n.title.toLowerCase().includes(q))
    return send(res, 200, { notes: found.slice(0, limit), total: found.length })
  }
  const archived = /^DELETE \/api\/notes\/([^/]+)$/.exec(route)
  if (archived) {
    t.notes = t.notes.filter((n) => n.id !== archived[1])
    return send(res, 204)
  }

  // Test routes. A real back serves them in its test environments only.
  if (route === "POST /api/test/notes") {
    for (const { title } of (await body(req)) as { title: string }[]) addNote(t, title)
    return send(res, 201)
  }
  if (route === "POST /api/test/sessions") {
    const token = crypto.randomUUID()
    t.sessions.set(token, ((await body(req)) as { name: string }).name)
    return send(res, 201, { token })
  }
  if (route === "DELETE /api/test/tenant") {
    tenants.delete(name)
    return send(res, 204)
  }
  return send(res, 404, { detail: `No ${route}` })
}

export function notesApi(): Plugin {
  return {
    name: "notes-api",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next()
        handle(req, res).catch((error) => send(res, 500, { detail: String(error) }))
      })
    },
  }
}
