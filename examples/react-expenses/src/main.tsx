import { exposeAgent } from "plainsteps/expose"
import { createRoot } from "react-dom/client"
import { App } from "./app"
import "./styles.css"

// The one line plainsteps needs. Keep it out of production builds.
if (import.meta.env.DEV) exposeAgent()

createRoot(document.getElementById("root")!).render(<App />)
