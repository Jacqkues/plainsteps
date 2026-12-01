import { defineConfig } from "@playwright/test"
import type { PlainstepsFixtures } from "plainsteps"
import { defineBddConfig } from "playwright-bdd"

const testDir = defineBddConfig({
  features: "features/**/*.feature",
  steps: "steps/**/*.ts",
})

const port = 5440

export default defineConfig<PlainstepsFixtures>({
  testDir,
  reporter: [["list"]],
  fullyParallel: true,
  use: {
    baseURL: `http://localhost:${port}`,
    // Every scenario's run must be a behaviour of the TLA+ model of the approval flow.
    plainstepsModel: { spec: "spec/Expenses.tla" },
  },
  // The same .feature files, twice: through the agent bridge, then like a person.
  projects: [
    { name: "bridge", use: { plainstepsMode: "bridge" } },
    { name: "real", use: { plainstepsMode: "real" } },
  ],
  webServer: {
    command: `pnpm vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
})
