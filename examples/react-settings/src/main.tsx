import { exposeAgent } from "plainsteps/expose"
import { mount } from "./screen"
import "./styles.css"

// The one line plainsteps needs. Keep it out of production builds.
if (import.meta.env.DEV) exposeAgent()

mount(document.getElementById("root")!)
