import { setupMockBackend, waitForAppReady } from './fixtures'
import { expect, test } from './test'

test('Guide Me answers locally and sends a question only after one-time consent', async () => {
  const reply = 'Synthetic section help from the loopback provider.'
  const fixture = await setupMockBackend({ mockServer: { replyForPrompt: () => reply } })
  try {
    await waitForAppReady(fixture)
    const { page, mock } = fixture
    const composer = page.locator('[data-slot="composer-rich-input"][contenteditable="true"]:visible').first()
    const draft = 'Keep this unrelated chat draft.'
    await composer.fill(draft)
    const count = mock.receivedPrompts.length
    await page.getByRole('button', { name: 'Guide me', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Guide Me' })
    const field = dialog.getByRole('textbox', { name: 'Ask about this section' })
    const log = dialog.getByRole('log', { name: 'Guide Me conversation' })
    await field.fill('What can I do here?')
    await field.press('Enter')
    await expect(log).toContainText(/message|chat/i)
    await expect(dialog.getByRole('button', { name: 'Ask configured model once' })).toHaveCount(0)
    await field.fill('Can Hebri calibrate a thermal spectrometer?')
    await field.press('Enter')
    const consent = dialog.getByRole('button', { name: 'Ask configured model once' })
    await expect(consent).toBeVisible()
    expect(mock.receivedPrompts.length).toBe(count)
    await consent.click()
    await expect(log).toContainText(reply, { timeout: 30_000 })
    expect(mock.receivedPrompts.slice(count)).toHaveLength(1)
    expect(mock.receivedPrompts[count]).toContain('thermal spectrometer')
    expect(mock.receivedPrompts[count]).not.toContain(draft)
    await field.press('Escape')
    await expect(composer).toHaveText(draft)
  } finally {
    await fixture.cleanup()
  }
})

test('local walkthroughs finish without model calls and preserve the draft', async ({}, info) => {
  test.setTimeout(180_000)
  const fixture = await setupMockBackend()
  try {
    const { page, mock } = fixture
    await waitForAppReady(fixture)
    await page.getByRole('button', { name: 'Simple', exact: true }).click()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const input = page.locator('[data-slot="composer-rich-input"][contenteditable="true"]:visible').first()
    await input.fill('Keep this unsent checklist draft.')
    const before = mock.receivedPrompts.length
    const guide = page.getByRole('button', { name: 'Guide me', exact: true })
    const popup = page.locator('.driver-popover')
    const walkthroughs = [
      ['Write your first message', 'Write one small request', 'Send when you are ready'],
      ['Explore skills', 'Find a skill', 'Review before enabling'],
      ['Review an app connection', 'Check service availability and access'],
      ['Review a plugin', 'Inspect before installing'],
      ['Find generated files', 'Browse artifacts', 'Narrow the list'],
      ['Use your Synapsek account', 'Connect and check usage']
    ]
    for (const [title, ...steps] of walkthroughs) {
      await guide.click()
      await page.getByRole('button', { name: `Start ${title}`, exact: true }).click()
      for (let index = 0; index < steps.length; index++) {
        await expect(popup).toContainText(steps[index]!, { timeout: 15_000 })
        await expect(page.locator('.driver-active-element:visible')).toHaveCount(1)
        await page.screenshot({ path: info.outputPath(`${title.replaceAll(' ', '-')}-${index}.png`) })
        await popup.getByRole('button', { name: index === steps.length - 1 ? /^Finish/ : /^Next/ }).click()
      }
      await expect(popup).toHaveCount(0)
      await expect(input).toHaveText('Keep this unsent checklist draft.')
      expect(mock.receivedPrompts.length).toBe(before)
    }
  } finally {
    await fixture.cleanup()
  }
})

test('walkthroughs support keyboard pause and resume in a narrow window', async ({}, info) => {
  const fixture = await setupMockBackend()
  try {
    const { page } = fixture
    await waitForAppReady(fixture)
    await fixture.app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]!
      if (window.isMaximized()) window.unmaximize()
      window.setMinimumSize(640, 600)
      window.setSize(640, 900)
    })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const guide = page.getByRole('button', { name: 'Guide me', exact: true })
    // Open the narrow sidebar through the same shell button users have.
    if (!(await guide.isVisible())) {
      await page
        .getByRole('button', { name: /^(Show|Hide) sidebar/i })
        .first()
        .click()
    }
    await guide.focus()
    await guide.press('Enter')
    await page.getByRole('button', { name: 'Start Write your first message', exact: true }).click()
    const popup = page.locator('.driver-popover')
    await expect(popup).toContainText('Write one small request')
    await expect(popup.getByRole('button', { name: /^Next/ })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(popup).toContainText('Send when you are ready')
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    if (!(await guide.isVisible())) {
      await page
        .getByRole('button', { name: /^(Show|Hide) sidebar/i })
        .first()
        .click()
    }
    await guide.click()
    await page.getByRole('button', { name: 'Resume Write your first message', exact: true }).click()
    await expect(popup).toContainText('Send when you are ready')
    const box = await popup.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth))
    await page.screenshot({ path: info.outputPath('narrow-resumed-guide.png') })
    await popup.getByRole('button', { name: /^Finish/ }).click()
    await expect(popup).toHaveCount(0)
  } finally {
    await fixture.cleanup()
  }
})
