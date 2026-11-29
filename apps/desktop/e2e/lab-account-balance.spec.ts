import { setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

// UI qualification only: the IPC supplies synthetic account data; no account or model calls.
for (const [hasPurchasedCredits, purchasedAvailableCredits] of [[false, 0], [true, 500], [true, 0]] as const) {
test(`Lab token usage and purchased top-ups: purchased=${hasPurchasedCredits}, remaining=${purchasedAvailableCredits}`, async () => {
  const fixture = await setupMockBackend()
  try {
    await waitForAppReady(fixture)
    await fixture.app.evaluate(({ ipcMain }, purchase) => {
      ipcMain.removeHandler('hebri:synapsek-account')
      ipcMain.handle('hebri:synapsek-account', () => ({ ok: true, value: {
        state: 'signed_in', account: {
          userId: '11111111-1111-4111-8111-111111111111', email: 'balance-qa@example.com', managedInferenceEnabled: true,
          billing: { plan: 'base', sku: 'plus', status: 'active', accessSource: 'stripe', includedMonthlyCredits: 0, personalPricingRevision: 'personal_20261121' },
          usage: { period: '2026-11', remainingIncludedCredits: 2148, reservedIncludedCredits: 0, ...purchase, monthTokens: 1234, debtCredits: 0,
            modelSpend: { availableUsd: 5.728, basis: 'paid_period' } }
        }
      } }))
    }, { hasPurchasedCredits, purchasedAvailableCredits })
    await fixture.page.evaluate(() => { location.hash = '#/settings?tab=billing' })
    await expect(fixture.page.getByText('Tokens used this month', { exact: true })).toBeVisible()
    const account = fixture.page.getByRole('region', { name: 'Synapsek account', exact: true })
    await expect(account.getByText('1,234', { exact: true })).toBeVisible()
    await expect(account.getByText(/USD\s+5\.728/)).toHaveCount(0)
    await expect(account.getByText('Purchased credits remaining')).toHaveCount(hasPurchasedCredits ? 1 : 0)
    if (hasPurchasedCredits) {
      await expect(account.getByText(String(purchasedAvailableCredits), { exact: true })).toBeVisible()
    }
    await expect(account.getByText('2,148')).toHaveCount(0)
    await expect(account.getByText('Tokens this month')).toHaveCount(0)
    for (const width of [1280, 640]) {
      await fixture.app.evaluate(({ BrowserWindow }, w) => {
        const window = BrowserWindow.getAllWindows()[0]!
        window.setMinimumSize(640, 600)
        window.setSize(w, 900)
      }, width)
      await expect(account.getByRole('button', { name: 'Buy extra credits', exact: true })).toBeVisible()
      await expect.poll(() => fixture.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2)
      await fixture.page.screenshot({ path: test.info().outputPath(`account-balance-${width}.png`) })
    }
  } finally {
    await fixture.cleanup()
  }
})
}
