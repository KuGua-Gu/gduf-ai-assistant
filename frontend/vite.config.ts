import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 开发时把 /api 代理到本地 FastAPI（默认 8000），生产由 FastAPI 托管 dist 产物。
const API_PROXY = {
  '/api': {
    target: process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:8000',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: API_PROXY,
  },
  // E2E 用 vite preview 跑构建产物，同样需要 /api 代理。
  preview: {
    proxy: API_PROXY,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // 把 React 与 ECharts 拆开，业务代码改动时这两块缓存不失效。
        manualChunks: {
          react: ['react', 'react-dom'],
          charts: ['echarts/core', 'echarts/charts', 'echarts/components', 'echarts/renderers'],
        },
      },
    },
  },
})
