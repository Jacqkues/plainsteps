import "@ui-sdk/core/web.css"
import "./styles.css"
import { exposeAgent } from "plainsteps/expose"
import { createRoot } from "react-dom/client"
import { App } from "./app"

if (import.meta.env.DEV) exposeAgent()

createRoot(document.getElementById("root")!).render(<App />)
