/**
 * Vitest 单元/组件测试配置。
 * 与 vite.config.ts 分开，避免测试字段混进生产构建配置。
 */
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    // Windows / 受限 CI 上 worker 线程容易触发堆内存报错，统一用单进程 fork。
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    css: false,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/components/**', 'src/pages/**', 'src/api/**', 'src/lib/**', 'src/hooks/**'],
      exclude: ['src/**/*.{test,spec}.{ts,tsx}', 'src/test/**'],
    },
  },
})
