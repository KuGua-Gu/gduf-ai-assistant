/**
 * 生成 docs/assets 下的前端验收截图（桌面总览 / 确认卡片 / 账单 / 统计 / 预算 / 移动端）。
 *
 * 用法（在 frontend/ 下）：
 *   npm run build && npm run screenshots
 *
 * 脚本会自行启动：离线规则后端（8010，独立临时库）+ vite preview（5180），
 * 通过真实接口灌入演示数据，再用浏览器截图；结束后自动关闭服务。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = dirname(fileURLToPath(import.meta.url))
const frontendDir = resolve(here, '..')
const repoRoot = resolve(frontendDir, '..')
const outputDir = resolve(repoRoot, 'docs', 'assets')

const BACKEND_PORT = 8010
const FRONTEND_PORT = 5180
const API = `http://127.0.0.1:${BACKEND_PORT}/api`
const APP = `http://127.0.0.1:${FRONTEND_PORT}`

const children = []
function shutdown() {
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM')
  }
}
process.on('exit', shutdown)
process.on('SIGINT', () => {
  shutdown()
  process.exit(130)
})

async function waitFor(url, label, timeoutMs = 90_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {
      /* 服务还没起来 */
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 500))
  }
  throw new Error(`等待 ${label} 超时：${url}`)
}

async function api(path, init) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  if (!response.ok) {
    throw new Error(`${init?.method ?? 'GET'} ${path} -> ${response.status} ${await response.text()}`)
  }
  return response.json()
}

const SEED_EXPENSES = [
  '午饭 25 元',
  '打车 18.5 元',
  '超市采购 128.5 元',
  '咖啡 22 元',
  '电影票 45 元',
  '房租 2500 元',
  '奶茶 18 元',
]

function todayInShanghai() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
}

async function seed() {
  const today = todayInShanghai()
  const month = today.slice(0, 7)
  const dayOfMonth = Number(today.slice(8, 10))
  let sessionId = ''

  for (const message of SEED_EXPENSES) {
    const chat = await api('/chat', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId || undefined, message }),
    })
    sessionId = chat.session_id
    if (!chat.pending_actions?.length) {
      console.warn(`跳过（离线规则未生成卡片）：${message}`)
      continue
    }
    await api('/chat/confirm', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, actions: chat.pending_actions }),
    })
  }

  // 把账单分散到本月已过去的日子，让趋势图/账单页看起来像真实使用记录
  const listed = await api(`/transactions?start_date=${month}-01&end_date=${today}&limit=200`)
  for (const [index, row] of listed.items.entries()) {
    const day = String(1 + (index % Math.max(dayOfMonth, 1))).padStart(2, '0')
    await api(`/transactions/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ occurred_at: `${month}-${day}` }),
    })
  }

  for (const [scope, amount] of [
    ['total', 3000],
    ['餐饮', 1200],
    ['交通', 400],
    ['购物', 800],
  ]) {
    await api('/budgets', {
      method: 'PUT',
      body: JSON.stringify({ month, scope, amount }),
    })
  }

  if (sessionId) {
    await api(`/chat/session/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }).catch(() => {})
  }
}

async function launchBrowser() {
  const channel = process.env.E2E_CHANNEL ?? 'msedge'
  try {
    return await chromium.launch({ channel })
  } catch (error) {
    console.warn(`无法启动 ${channel}，回退到 Playwright 自带 Chromium：${error.message}`)
    return chromium.launch()
  }
}

async function capture(browser) {
  mkdirSync(outputDir, { recursive: true })
  const consoleErrors = []

  // —— 桌面 ——
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  })
  const page = await desktop.newPage()
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  await page.goto(APP)
  await page.getByText('说一句话，就记一笔').waitFor()

  // 留一张待确认卡片，截「对话 + 确认卡片」总览
  await page.getByPlaceholder(/例如：午饭 25 元/).fill('和朋友吃火锅 168 元')
  await page.getByRole('button', { name: '发送' }).click()
  const card = page.getByRole('article', { name: '记账确认 1' })
  await card.waitFor()
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(outputDir, 'frontend-desktop-overview.png') })
  await card.screenshot({ path: join(outputDir, 'frontend-confirm-card.png') })

  await page.getByRole('button', { name: /账单流水/ }).filter({ visible: true }).first().click()
  await page.getByRole('heading', { name: '账单流水' }).waitFor()
  await page.getByText('共').first().waitFor()
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(outputDir, 'frontend-transactions.png') })

  await page.getByRole('button', { name: /消费统计/ }).filter({ visible: true }).first().click()
  await page.getByRole('heading', { name: '消费统计' }).waitFor()
  await page.locator('canvas').first().waitFor()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(outputDir, 'frontend-stats.png') })

  await page.getByRole('button', { name: /月度预算/ }).filter({ visible: true }).first().click()
  await page.getByRole('heading', { name: '月度预算' }).waitFor()
  await page.getByText('总预算（元）').waitFor()
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(outputDir, 'frontend-budgets.png') })
  await desktop.close()

  // —— 移动端 ——
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  })
  const mobilePage = await mobile.newPage()
  mobilePage.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  mobilePage.on('pageerror', (error) => consoleErrors.push(error.message))

  await mobilePage.goto(APP)
  await mobilePage.getByText('说一句话，就记一笔').waitFor()
  await mobilePage.getByPlaceholder(/例如：午饭 25 元/).fill('奶茶 18 元')
  await mobilePage.getByRole('button', { name: '发送' }).click()
  await mobilePage.getByRole('article', { name: '记账确认 1' }).waitFor()
  await mobilePage.waitForTimeout(600)
  await mobilePage.screenshot({ path: join(outputDir, 'frontend-mobile-overview.png') })
  await mobile.close()

  return consoleErrors
}

async function main() {
  if (!existsSync(join(frontendDir, 'dist', 'index.html'))) {
    throw new Error('frontend/dist 不存在，请先执行 npm run build')
  }

  const viteBin = join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js')
  const backend = spawn(process.execPath, [join('e2e', 'start-backend.mjs')], {
    cwd: frontendDir,
    env: { ...process.env, E2E_BACKEND_PORT: String(BACKEND_PORT) },
    stdio: 'ignore',
  })
  children.push(backend)

  const preview = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(FRONTEND_PORT), '--strictPort'],
    {
      cwd: frontendDir,
      env: { ...process.env, VITE_PROXY_TARGET: `http://127.0.0.1:${BACKEND_PORT}` },
      stdio: 'ignore',
    },
  )
  children.push(preview)

  await waitFor(`${API}/health`, '后端')
  await waitFor(APP, '前端预览')
  await seed()

  const browser = await launchBrowser()
  try {
    const errors = await capture(browser)
    if (errors.length > 0) {
      throw new Error(`浏览器控制台出现错误：\n${errors.join('\n')}`)
    }
  } finally {
    await browser.close()
  }

  console.log(`截图已生成：${outputDir}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(shutdown)
