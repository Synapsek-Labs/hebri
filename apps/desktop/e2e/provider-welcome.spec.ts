import { buildAppEnv, launchDesktop, setupMockBackend, setupNoProvider, waitForAppReady } from './fixtures'
import { expect, test } from './test'

test('unfinished provider setup returns after reload and app restart', async () => {
  test.setTimeout(180_000)
  const fixture = await setupNoProvider()
  let reopened: Awaited<ReturnType<typeof launchDesktop>> | undefined
  try {
    const { page, app } = fixture
    const choice = page.getByRole('button', { name: 'Use Synapsek', exact: true })
    await expect(choice).toBeVisible({ timeout: 90_000 })
    await expect(page.getByText(/Run `hebri model`/)).toHaveCount(0)
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]!
      window.setMinimumSize(640, 600)
      window.setSize(640, 640)
    })
    await choice.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByRole('button', { name: 'Set up later', exact: true })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(choice).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Sign in and use Synapsek Auto', exact: true })).toBeVisible()
    await expect(page.getByText('New to Synapsek?', { exact: false })).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(2)
    await page.screenshot({ path: test.info().outputPath('synapsek-connect-narrow.png') })
    await page.getByRole('button', { name: 'Back to connection choices' }).click()
    await page.getByRole('button', { name: 'Use my own provider', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Use my own API key', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Back to connection choices' }).click()
    await page.screenshot({ path: test.info().outputPath('provider-welcome-narrow.png') })
    await page.getByRole('button', { name: 'Set up later', exact: true }).click()
    await expect(choice).toHaveCount(0)
    // Older versions stored this forever. Upgrading must recover setup too.
    await page.evaluate(() => localStorage.setItem('hermes-onboarding-skipped-v1', '1'))
    await page.reload()
    await expect(choice).toBeVisible({ timeout: 60_000 })
    await page.getByRole('button', { name: 'Set up later', exact: true }).click()
    await app.close()
    reopened = await launchDesktop(buildAppEnv(fixture.sandbox))
    await expect(reopened.page.getByRole('button', { name: 'Use Synapsek', exact: true })).toBeVisible({
      timeout: 60_000
    })
    await reopened.page.screenshot({ path: test.info().outputPath('provider-welcome-reopened.png') })
  } finally {
    await reopened?.app.close()
    await fixture.cleanup()
  }
})

test('an existing working provider opens directly into Hebri', async () => {
  const fixture = await setupMockBackend()
  try {
    await waitForAppReady(fixture)
    await expect(fixture.page.getByRole('button', { name: 'Use my own provider', exact: true })).toHaveCount(0)
    await expect(fixture.page.getByRole('button', { name: 'Set up later', exact: true })).toHaveCount(0)
  } finally {
    await fixture.cleanup()
  }
})
