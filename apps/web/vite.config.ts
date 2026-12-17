import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url))
const envDir = fileURLToPath(new URL('../../', import.meta.url))
const env = loadEnv('development', envDir, '')
export default defineConfig({
  root,
  envDir,
  cacheDir: process.env.NODE_ENV === 'test' ? 'node_modules/.vite-test' : 'node_modules/.vite',
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'schemas', test: /node_modules\/zod\// },
            { name: 'prosemirror', test: /node_modules\/prosemirror-/ },
            { name: 'sync', test: /node_modules\/(yjs|lib0|y-protocols|@hocuspocus)\// },
          ],
        },
      },
    },
  },
  resolve: { alias: { '@': root + 'src' }, dedupe: ['yjs', 'react', 'react-dom'] },
  server: {
    strictPort: true,
    port: Number(new URL(env.APP_ORIGIN || 'http://localhost:5173').port) || 5173,
    proxy: {
      '/api': 'http://127.0.0.1:' + env.API_PORT,
      '/collab': { target: 'ws://127.0.0.1:' + env.WS_PORT, ws: true },
    },
  },
})
