import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { notesApi } from "./server/api.ts"

export default defineConfig({ plugins: [react(), notesApi()] })
