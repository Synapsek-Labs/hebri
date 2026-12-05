import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

test('Telegram manual setup uses the real local backend without a QR service or bot connection', async ({}, info) => {
  test.setTimeout(180_000)
  const fixture = await setupMockBackend()
  try {
    const { page, sandbox, mock } = fixture
    await waitForAppReady(fixture)
    await page.evaluate(() => {
      location.hash = '#/settings?tab=messaging'
    })
    await page.getByRole('button', { name: /^Telegram/ }).click()
    await expect(page.getByText(/QR setup is not available/)).toBeVisible()
    await expect(page.getByRole('button', { name: /Create with QR/ })).toHaveCount(0)
    const token = page.locator('#messaging-field-TELEGRAM_BOT_TOKEN')
    await expect(token).toHaveAttribute('type', 'password')
    await token.fill('123456789:fake-only-for-isolated-lab-testing')
    await page.locator('#messaging-field-TELEGRAM_ALLOWED_USERS').fill('123456789')
    await page.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(token).toHaveValue('')
    await expect
      .poll(() => readFileSync(join(sandbox.hermesHome, '.env'), 'utf8'))
      .toContain('fake-only-for-isolated-lab-testing')
    // Saving configuration is not permission to enable a bot or start a provider exchange.
    await expect(page.getByRole('switch', { name: 'Enable Telegram', exact: true })).not.toBeChecked()
    await expect(page.getByText('fake-only-for-isolated-lab-testing', { exact: false })).toHaveCount(0)
    for (const width of [1280, 640]) {
      await fixture.app.evaluate(({ BrowserWindow }, w) => {
        const window = BrowserWindow.getAllWindows()[0]!
        window.setMinimumSize(640, 600)
        window.setSize(w, 900)
      }, width)
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(2)
      await page.screenshot({ path: info.outputPath(`telegram-manual-${width}.png`) })
    }
    expect(mock.receivedPrompts).toHaveLength(0)
  } finally {
    await fixture.cleanup()
  }
})
