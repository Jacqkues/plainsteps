import { defineConfig } from "@playwright/test"
import type { PlainstepsFixtures } from "plainsteps"
import { defineBddConfig } from "playwright-bdd"

const testDir = defineBddConfig({
  features: "features/**/*.feature",
  steps: "steps/**/*.ts",
})

const port = 5460

export default defineConfig<PlainstepsFixtures>({
  testDir,
  reporter: [["list"]],
  fullyParallel: true,
  use: { baseURL: `http://localhost:${port}` },
  // The same .feature files over two backs. The fake one, through the agent bridge and like a
  // person; the real one (the dev server's API, through its test routes) like a person.
  projects: [
    { name: "bridge", use: { plainstepsMode: "bridge", plainstepsData: "./data/fake-back.ts" } },
    { name: "real", use: { plainstepsMode: "real", plainstepsData: "./data/fake-back.ts" } },
    { name: "server", use: { plainstepsMode: "real", plainstepsData: "./data/server.ts" } },
  ],
  webServer: {
    command: `pnpm vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
})
