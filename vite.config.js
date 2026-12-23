import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "./",
  test: {
    environment: "jsdom",
    setupFiles: ["tests/setup.js"],
    include: ["tests/**/*.test.{js,jsx}"],
    coverage: { include: ["src/**/*.{js,jsx}"], exclude: ["src/main.jsx"] },
  },
})
