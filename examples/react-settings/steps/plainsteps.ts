import { registerSteps, test } from "plainsteps"
import { createBdd } from "playwright-bdd"

export { test }
registerSteps(createBdd(test))
