import type { Row } from "plainsteps"

// How both adapters read a notes table, so a spec means the same thing over either back.
// "Given 9 more notes" gives rows with only "#": they become "Note 1" to "Note 9".
export const noteTitle = (row: Row) => row.title ?? row.titre ?? `Note ${row["#"]}`
