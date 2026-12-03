/**
 * 移动端 E2E：底部标签导航、记账确认、无横向溢出。
 */
import { expect, test, type Page } from '@playwright/test'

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

test('移动端：记账 → 确认 → 账单列表可见，且无横向滚动', async ({ page }) => {
  const consoleErrors = trackConsole(page)
  await page.goto('/')
  await expect(page.getByText('说一句话，就记一笔')).toBeVisible()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  await page.getByPlaceholder(/例如：午饭 25 元/).fill('咖啡 22 元')
  await page.getByRole('button', { name: '发送' }).click()

  const card = page.getByRole('article', { name: '记账确认 1' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: '确认入账' }).click()
  await expect(card.getByText('✓ 已入账')).toBeVisible()

  await nav(page, '账单流水')
  await expect(page.getByRole('heading', { name: '账单流水' })).toBeVisible()
  const item = page.locator('li').filter({ hasText: '咖啡' })
  await expect(item).toBeVisible()
  await expect(item).toContainText('22.00')

  const overflowAfter = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflowAfter).toBeLessThanOrEqual(0)

  expect(consoleErrors).toEqual([])
})
