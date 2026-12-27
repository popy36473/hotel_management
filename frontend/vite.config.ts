import { readdirSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const { API_GATEWAY_URL } = loadEnv(mode, process.cwd(), 'API_GATEWAY_')
  const proxy = {
    '/api': {
      target: API_GATEWAY_URL || 'http://localhost:8080',
      changeOrigin: true,
    },
  }

  return {
    plugins: [react(), tailwindcss()],
    define: { __LOCAL_PHOTOS__: JSON.stringify(readdirSync('public/images')) },
    server: { host: 'localhost', port: 5173, strictPort: true, proxy },
    preview: { proxy },
  }
})
