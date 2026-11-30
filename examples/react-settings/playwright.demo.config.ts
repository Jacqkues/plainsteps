// Records the README GIF: the benchmark task as one scenario, in a real browser, slowed down.
import { defineConfig } from "@playwright/test"
import type { PlainstepsFixtures } from "plainsteps"
import { defineBddConfig } from "playwright-bdd"

const testDir = defineBddConfig({
  features: "demo/*.feature",
  steps: ["steps/**/*.ts", "demo/hud.ts"],
  outputDir: ".features-gen-demo",
})

const port = Number(process.env.DEMO_PORT ?? 5420)

export default defineConfig<PlainstepsFixtures>({
  testDir,
  outputDir: process.env.DEMO_OUT ?? "test-results/demo",
  reporter: [["list"]],
  workers: 1,
  use: {
    baseURL: `http://localhost:${port}`,
    plainstepsMode: "real",
    viewport: { width: 520, height: 640 },
    video: { mode: "on", size: { width: 520, height: 640 } },
    launchOptions: { slowMo: 220 },
  },
  webServer: {
    command: `pnpm vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
})
