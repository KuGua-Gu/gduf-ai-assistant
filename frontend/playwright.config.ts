/**
 * Playwright E2E 配置：
 * - 后端：e2e/start-backend.mjs（8010，离线规则模式，独立临时库）
 * - 前端：构建产物 + vite preview（5174，/api 代理到 8010）
 * 因此 E2E 验证的就是「最终代码 + 生产形态」，与 FastAPI 托管 dist 一致。
 */
import { defineConfig, devices } from '@playwright/test'

const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT ?? 5174)
const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT ?? 8010)
const baseURL = `http://127.0.0.1:${FRONTEND_PORT}`

// 本机默认用已安装的 Edge（免下载 Chromium）；CI 用 Playwright 自带 Chromium。
const channel = process.env.CI ? undefined : (process.env.E2E_CHANNEL ?? 'msedge')

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      testMatch: /desktop\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1440, height: 960 } },
    },
    {
      name: 'mobile',
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices['Pixel 5'], channel },
    },
  ],
  webServer: [
    {
      command: 'node ./e2e/start-backend.mjs',
      url: `http://127.0.0.1:${BACKEND_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: { E2E_BACKEND_PORT: String(BACKEND_PORT) },
    },
    {
      command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${FRONTEND_PORT} --strictPort`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        VITE_PROXY_TARGET: `http://127.0.0.1:${BACKEND_PORT}`,
      },
    },
  ],
})
