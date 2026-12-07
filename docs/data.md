# A scenario's data

A scenario that shows a list, a total or a signed-in user depends on data. If that data lives
somewhere else (a fixture file, a seeded database, whatever the test account holds), the
scenario can't be read alone, and changing the data breaks scenarios that have nothing to do with
it. plainsteps puts the data in the spec: each scenario says what there is, in its Background and
its own Givens, and starts from nothing else.

```gherkin
Background:
  Given the notes, newest first:
    | title              |
    | Groceries          |
    | Book the dentist   |

Scenario: Only the first ten
  Given 9 more notes
  And I am signed in as "Alice"
  And I am on "/"
  Then I see "Showing 10 of 11 notes"
```

## The steps

| English | Français | Calls |
| --- | --- | --- |
| `the <kind>:` + a table | `les <kind> :` + a table | `tables[kind](rows, ctx)` |
| `the <kind>, <comment>:` + a table | `les <kind>, <comment> :` | the same; the comment is for the reader |
| `8 more <kind>` | `8 autres <kind>` | `tables[kind]` with 8 rows holding only `#`, `"1"` to `"8"` |
| `I am signed in as "Alice"` | `je suis connecté(e) en tant que "Alice"` | `login("Alice", ctx)` |

A row is the table's line by column header; an empty cell is left out of it. `<kind>` is what the
spec calls the data, matched against the adapter's table names without regard to case.

## The adapter

How the data gets there belongs to the app, in an adapter:

```ts
// data/fake-back.ts
import { defineData } from "plainsteps"

export default defineData({
  setup(ctx) { … },                 // before each scenario: start from nothing, install routes
  tables: {
    notes(rows, ctx) { … },         // "the notes:" and "9 more notes"
  },
  login(account, ctx) { … },        // "I am signed in as …"
  cleanup(ctx) { … },               // after each scenario, passed or failed
})
```

`ctx` holds the scenario's `page`, an API `request` context, the `baseURL`, a `state` object the
hooks share, and a `marker`: a string unique to this run of the scenario. Put the marker on
everything the scenario creates, to find it again and remove it, and to keep scenarios that run
side by side out of each other's data.

Pick the adapter per Playwright project, by module path from the folder of
`playwright.config.ts` (or pass the adapter itself):

```ts
projects: [
  { name: "bridge", use: { plainstepsMode: "bridge", plainstepsData: "./data/fake-back.ts" } },
  { name: "real",   use: { plainstepsMode: "real",   plainstepsData: "./data/fake-back.ts" } },
  { name: "server", use: { plainstepsMode: "real",   plainstepsData: "./data/server.ts" } },
]
```

The adapter only puts data in place. It checks nothing, so it can't make a scenario pass.

## Order

plainsteps runs `setup`, then the steps, then `cleanup`. The data and the sign-in come before
`I am on`: a page loads its data when it opens, so a table after that can't change what it shows.
plainsteps refuses it, with the step's name, instead of letting the scenario fail for no clear reason.

## Two backs, one spec

The same `.feature` runs over any adapter. Two are worth having:

- **A fake back in the page.** `setup` installs `page.route` on the app's API paths and answers
  from what the tables put in `ctx.state`. It runs in seconds, on every change, with the app's real
  API client. Match the API by path (`url.pathname.startsWith("/api/")`): a glob like
  `**/api/**` also catches the app's own modules under a `src/api/` folder. Answer a call the fake
  doesn't know with an error that names it, rather than leaving the page waiting.
- **The real back, in a test environment.** The tables call test routes the back serves there
  only (create these rows, open a session for this account, remove everything with this marker),
  and `cleanup` removes it all. This catches what the fake can't: the back filtering, sorting or
  counting differently.

Both must read a table the same way: share that in one function (see `examples/react-notes/data/rows.ts`).

When the real back has no test routes, an adapter can write to its database. That ties the spec
to the schema. And a test account the scenarios share isn't empty: a total like "Showing 1 of 12"
counts everything it holds. Give the suite an account of its own and empty it in `setup`, or
make each scenario a tenant of its own, as the example does with the marker.

## Example

[`examples/react-notes`](../examples/react-notes): a list of notes, a search, an archive button
and a signed-in user. Its features run three times: over a fake back through the bridge and like
a person, and over the dev server's API (`server/api.ts`, with test routes) like a person.
