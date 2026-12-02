// One page per UI SDK component, from UI SDK's own examples: /#slider, /#tree…
import { exposeAgent } from "plainsteps/expose"
import * as React from "react"
import { createRoot } from "react-dom/client"
import "./css/tokens.css"
import "./css/base.css"

const css = import.meta.glob("./css/*.css", { eager: true })
void css

const demos = import.meta.glob<{ Example: React.ComponentType }>("./demos/*.tsx", { eager: true })
const names = Object.keys(demos).map((file) => file.slice("./demos/".length, -".tsx".length))

if (import.meta.env.DEV) exposeAgent()

// @slow scenarios (or ?slow) give panels and popups the 400 ms transitions a real app has.
if ((window as { __slow?: boolean }).__slow || new URLSearchParams(location.search).has("slow")) {
  const style = document.createElement("style")
  style.textContent = `
    [role="tabpanel"], [role="dialog"], [data-slot="accordion-panel"], [data-accordion-panel] {
      transition: opacity 400ms;
    }
    [data-starting-style], [data-ending-style] { opacity: 0; }`
  document.head.append(style)
}

function App() {
  const [name, setName] = React.useState(() => location.hash.slice(1))
  React.useEffect(() => {
    const onHash = () => setName(location.hash.slice(1))
    addEventListener("hashchange", onHash)
    return () => removeEventListener("hashchange", onHash)
  }, [])
  const Example = demos[`./demos/${name}.tsx`]?.Example
  if (!Example)
    return (
      <nav>
        <h1>UI SDK gallery</h1>
        <ul>
          {names.map((n) => (
            <li key={n}>
              <a href={`#${n}`}>{n}</a>
            </li>
          ))}
        </ul>
      </nav>
    )
  return (
    <main data-example={name} style={{ padding: 24 }}>
      <h1 style={{ fontSize: 16 }}>{name}</h1>
      <Example key={name} />
    </main>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
