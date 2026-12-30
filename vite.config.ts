import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // The same bundle runs at / in the container and /tl/ behind OpenResty.
  base: './',
  plugins: [react()],
})
