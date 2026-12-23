import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), {
    name: 'nexa-release-version',
    apply: 'build',
    transformIndexHtml() {
      const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
      return [{ tag: 'meta', attrs: { name: 'nexa-version', content: version }, injectTo: 'head' }]
    },
  }],
  // Весь интерфейс в одном файле — около 500 КБ, это нормально; не предупреждаем
  build: { chunkSizeWarningLimit: 800 },
}))
