import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [tailwindcss()],
  esbuild: { jsx: 'automatic' },
  css: { postcss: { plugins: [] } },
  resolve: {
    dedupe: ['react', 'react-dom', 'motion', '@figma/expressive-components'],
    alias: {
      tailwindcss: fileURLToPath(new URL('./node_modules/tailwindcss/index.css', import.meta.url)),
    },
  },
})
