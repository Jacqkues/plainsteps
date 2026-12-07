// What the app asks its back. In tests, the back is the one data/ puts there: a fake one in the
// page, or the dev server's (server/api.ts) through its test routes.

export type Note = { id: string; title: string }
export type NotesPage = { notes: Note[]; total: number }

export const PAGE_SIZE = 10

export async function me(): Promise<string | null> {
  const response = await fetch("/api/me")
  if (!response.ok) return null
  return ((await response.json()) as { name: string }).name
}

export async function listNotes(query: string): Promise<NotesPage> {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) })
  if (query) params.set("q", query)
  const response = await fetch(`/api/notes?${params}`)
  if (!response.ok) throw new Error(`GET /api/notes: ${response.status}`)
  return response.json()
}

export async function archiveNote(id: string): Promise<void> {
  const response = await fetch(`/api/notes/${id}`, { method: "DELETE" })
  if (!response.ok) throw new Error(`DELETE /api/notes/${id}: ${response.status}`)
}
