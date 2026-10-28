import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxy = {
    '/api': {
      target: env.BACKEND_PROXY_TARGET || 'http://127.0.0.1:8000',
      // Preserve the browser Host/Origin for Django's CSRF checks.
      changeOrigin: false,
    },
  }
  return {
    // Production assets are served by WhiteNoise; development keeps Vite's root.
    base: mode === 'production' ? '/static/' : '/',
    plugins: [react(), tailwindcss()],
    server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
    preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy },
    test: {
      include: ['src/**/*.test.{js,jsx}'],
      environment: 'node',
      clearMocks: true,
      restoreMocks: true,
    },
  }
})
