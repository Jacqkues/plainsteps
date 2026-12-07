import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { useEffect, useState } from "react"
import { archiveNote, listNotes, me, type NotesPage } from "./api"

export function App() {
  const [user, setUser] = useState<string | null | undefined>(undefined)
  const [query, setQuery] = useState("")
  const [page, setPage] = useState<NotesPage | null>(null)

  useEffect(() => {
    me().then(setUser)
  }, [])

  useEffect(() => {
    let current = true
    listNotes(query.trim()).then((next) => current && setPage(next))
    return () => {
      current = false
    }
  }, [query])

  async function archive(id: string) {
    await archiveNote(id)
    setPage(await listNotes(query.trim()))
  }

  return (
    <main className="notes">
      <header>
        <h1>Notes</h1>
        {user === undefined ? null : <p>{user ? `Signed in as ${user}` : "Not signed in"}</p>}
      </header>
      <Field>
        <FieldLabel>Search notes</FieldLabel>
        <Input type="search" value={query} onValueChange={(value) => setQuery(value)} />
      </Field>
      {page === null ? null : page.total === 0 ? (
        <p>No notes</p>
      ) : (
        <>
          <ul>
            {page.notes.map((note) => (
              <li key={note.id}>
                <span>{note.title}</span>
                <Button aria-label={`Archive ${note.title}`} onClick={() => archive(note.id)}>
                  Archive
                </Button>
              </li>
            ))}
          </ul>
          <p>{`Showing ${page.notes.length} of ${page.total} notes`}</p>
        </>
      )}
    </main>
  )
}
