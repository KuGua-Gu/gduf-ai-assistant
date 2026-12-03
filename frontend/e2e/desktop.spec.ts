/**
 * 桌面端主流程 E2E（构建产物 + 真实后端）：
 * 记账 → 修改确认卡片 → 确认入账 → 账单可见；并覆盖统计、预算、OCR 确认。
 */
import { expect, test, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const RECEIPT = fileURLToPath(new URL('../../backend/samples/receipts/receipt-01.png', import.meta.url))

function trackConsole(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

async function nav(page: Page, label: string) {
  await page
    .getByRole('button', { name: new RegExp(label) })
    .filter({ visible: true })
    .first()
    .click()
}

async function sendMessage(page: Page, text: string) {
  await page.getByPlaceholder(/例如：午饭 25 元/).fill(text)
  await page.getByRole('button', { name: '发送' }).click()
}

test('记账 → 修改卡片 → 确认 → 账单可见', async ({ page }) => {
  const consoleErrors = trackConsole(page)
  await page.goto('/')
  await expect(page.getByText('说一句话，就记一笔')).toBeVisible()
  await expect(page.getByText('离线规则模式（未配置 Key）').first()).toBeVisible()

  await sendMessage(page, '午饭 25 元')

  const card = page.getByRole('article', { name: '记账确认 1' })
  await expect(card).toBeVisible()
  await expect(card.getByLabel('金额（元）')).toHaveValue('25')
  await expect(card.getByLabel('类别')).toHaveValue('餐饮')
  await expect(card.getByLabel('日期')).not.toHaveValue('')

  // 修改卡片：金额与商户以修改后为准
  await card.getByLabel('金额（元）').fill('26.5')
  await card.getByLabel('商户 / 场景').fill('午饭·牛肉面')
  await card.getByRole('button', { name: '确认入账' }).click()

  await expect(card.getByText('✓ 已入账')).toBeVisible()
  await expect(page.getByText(/已入账 1 笔/)).toBeVisible()

  // 账单页核对金额、类别、商户
  await nav(page, '账单流水')
  await expect(page.getByRole('heading', { name: '账单流水' })).toBeVisible()
  await expect(page.getByText('共').first()).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: '午饭·牛肉面' })
  await expect(row).toBeVisible()
  await expect(row).toContainText('26.50')
  await expect(row).toContainText('餐饮')
  await expect(row).toContainText('文本')

  expect(consoleErrors).toEqual([])
})

test('统计页图表渲染，预算页保存后即时回显', async ({ page }) => {
  const consoleErrors = trackConsole(page)
  await page.goto('/')
  await sendMessage(page, '打车 18.5 元')
  const card = page.getByRole('article', { name: '记账确认 1' })
  await card.getByRole('button', { name: '确认入账' }).click()
  await expect(page.getByText(/已入账 1 笔/)).toBeVisible()

  await nav(page, '消费统计')
  await expect(page.getByRole('heading', { name: '消费统计' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '类别占比' })).toBeVisible()
  // ECharts 使用 canvas 渲染，必须真的有画布才能算图表可用
  await expect
    .poll(async () => page.locator('canvas').count(), { timeout: 15_000 })
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: '按天' }).click()
  await expect(page.getByRole('heading', { name: '时间趋势' })).toBeVisible()

  await nav(page, '月度预算')
  await expect(page.getByRole('heading', { name: '月度预算' })).toBeVisible()
  const budgetForm = page.locator('section').filter({ hasText: '设置 / 修改预算' })
  await budgetForm.getByPlaceholder('1500').fill('2000')
  await budgetForm.getByRole('button', { name: /保存 .* 预算/ }).click()
  await expect(page.getByText(/已更新 .* 的总预算为 2,000\.00 元/)).toBeVisible()
  await expect(page.getByText('2,000.00', { exact: true })).toBeVisible()

  expect(consoleErrors).toEqual([])
})

test('上传小票 → OCR 确认卡片 → 入账', async ({ page }) => {
  const consoleErrors = trackConsole(page)
  await page.goto('/')

  await page.setInputFiles('input[type="file"]', RECEIPT)
  await expect(page.getByText(/附件：/)).toBeVisible()

  await sendMessage(page, '识别这张小票')
  const card = page.getByRole('article', { name: '记账确认 1' })
  await expect(card).toBeVisible()
  await expect(card.getByText('小票识别')).toBeVisible()
  await expect(card.getByLabel('金额（元）')).toHaveValue('25')

  await card.getByRole('button', { name: '确认入账' }).click()
  await expect(card.getByText('✓ 已入账')).toBeVisible()
  await expect(page.getByText(/已入账 1 笔/)).toBeVisible()

  await nav(page, '账单流水')
  const row = page.getByRole('row').filter({ hasText: '沙县小吃' })
  await expect(row).toBeVisible()
  await expect(row).toContainText('小票')
  await expect(row).toContainText('25.00')

  expect(consoleErrors).toEqual([])
})
