import { defineConfig } from "@playwright/test"
import type { PlainstepsFixtures } from "plainsteps"
import { defineBddConfig } from "playwright-bdd"
import { models } from "./models/models.ts"

const testDir = defineBddConfig({
  features: "features/**/*.feature",
  steps: "steps/**/*.ts",
})

const port = 5430

export default defineConfig<PlainstepsFixtures>({
  testDir,
  reporter: [["list"]],
  fullyParallel: true,
  use: {
    baseURL: `http://localhost:${port}`,
    // Generated scenarios tagged @model:Name: each step is checked against that TLA+ model.
    plainstepsModel: models,
  },
  projects: [
    // @real: a person can do it, but it goes through markup the bridge can't see, like a plain <button>.
    { name: "bridge", use: { plainstepsMode: "bridge" }, grepInvert: /@real/ },
    // @bridge: steps with no person-level equivalent yet.
    { name: "real", use: { plainstepsMode: "real" }, grepInvert: /@bridge/ },
  ],
  webServer: {
    command: `pnpm vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
})
