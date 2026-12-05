import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Local development: the page and the API share one address (like production with the Vercel rewrite),
  // so the login cookie is first-party. Set VITE_API_URL=/ to use it.
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
