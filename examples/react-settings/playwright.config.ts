import { defineConfig } from "@playwright/test"
import type { PlainstepsFixtures } from "plainsteps"
import { defineBddConfig } from "playwright-bdd"

const testDir = defineBddConfig({
  features: "features/**/*.feature",
  steps: "steps/**/*.ts",
})

const port = 5410

export default defineConfig<PlainstepsFixtures>({
  testDir,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}` },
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
