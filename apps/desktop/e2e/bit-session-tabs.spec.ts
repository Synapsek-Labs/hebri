import * as fs from 'node:fs'
import * as path from 'node:path'

import { gate, startScriptedProvider } from './core/provider'
import {
  buildAppEnv,
  createSandbox,
  launchDesktop,
  waitForAppReady,
  writeEnvFile,
  writeMockProviderConfig
} from './fixtures'
import { RealSessionBuilder } from './real-session-builder'
import { expect, test } from './test'

test('Bit tabs stay with their owner across new chats, background replies, close-all and native restart', async () => {
  test.setTimeout(360_000)
  const provider = await startScriptedProvider()
  const sandbox = createSandbox('bit-session-tabs')
  writeMockProviderConfig(sandbox.hermesHome, provider.url)
  writeEnvFile(sandbox.hermesHome)
  const tiles: Array<Record<string, unknown>> = []
  const canonical: Record<string, string> = {}
  const hold = gate()

  for (const profile of ['alpha', 'beta']) {
    const home = path.join(sandbox.hermesHome, 'profiles', profile)
    fs.mkdirSync(home, { recursive: true })
    writeMockProviderConfig(home, provider.url)
    writeEnvFile(home)
    const builder = await RealSessionBuilder.start(home)

    try {
      for (const [index, title] of ['Bot Chat', `${profile} project`].entries()) {
        const marker = `U${index + 1}-seed${profile}`
        provider.script(marker, [{ text: [`${profile.toUpperCase()}_HISTORY_${index}`] }])
        const session = await builder.createSession({ title, turns: [marker] })

        if (index === 0) {
          canonical[profile] = session.sessionId
        }

        tiles.push({
          storedSessionId: session.sessionId,
          dir: 'center',
          anchor: 'workspace',
          workspaceMode: 'bots',
          workspaceOwnerKey: `bot:local::${profile}`,
          ...(index === 0 ? { workspaceTabTitle: title } : {}),
          ownerRoute: { connectionId: 'local', mode: 'local', profile, targetProfile: profile }
        })
      }
    } finally {
      await builder.close()
    }
  }

  const env = buildAppEnv(sandbox)
  let { app, page } = await launchDesktop(env)

  try {
    await waitForAppReady({ app, page, sandbox, cleanup: async () => {} }, 120_000)
    await page.evaluate(saved => {
      localStorage.setItem('hermes.desktop.sessionTiles.v2', JSON.stringify({ __bots_workspace__: saved }))
    }, tiles)
    await page.reload()
    await waitForAppReady({ app, page, sandbox, cleanup: async () => {} }, 120_000)

    const selectBit = async (name: string) => {
      await page
        .getByRole('tab', { name: /^(Bits|Bots)$/, exact: true })
        .or(page.getByRole('button', { name: /^(Bits|Bots)$/, exact: true }))
        .first()
        .click()
      await page.locator(`[data-slot="bots-roster"] [data-roster-key="local::${name}"]`).click()
    }

    const visibleChats = () =>
      page.locator('[data-tree-tab^="session-tile:"]:visible, [data-tree-tab="workspace"]:visible')

    const storedTabs = () =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('hermes.desktop.sessionTiles.v2') || '{}').__bots_workspace__ as Array<{
            storedSessionId: string
            workspaceOwnerKey: string
          }>
      )

    const assertOwner = async (name: string, count: number) => {
      await expect(visibleChats()).toHaveCount(count, { timeout: 30_000 })

      const visible = await visibleChats().evaluateAll(elements =>
        elements.map(el => el.getAttribute('data-tree-tab')!.replace('session-tile:', ''))
      )

      const saved = await storedTabs()
      expect(
        visible.every(id =>
          saved.some(tile => tile.storedSessionId === id && tile.workspaceOwnerKey === `bot:local::${name}`)
        )
      ).toBe(true)
    }

    await selectBit('alpha')
    await assertOwner('alpha', 2)
    const composer = () => page.locator('[contenteditable="true"]:visible').first()
    await expect(composer()).toBeVisible({ timeout: 60_000 })
    await page.locator(`[data-tree-tab="session-tile:${canonical.alpha}"]`).click()
    await expect(page.getByRole('paragraph').filter({ hasText: /^ALPHA_HISTORY_0$/, visible: true })).toBeVisible({
      timeout: 60_000
    })
    await page.screenshot({ path: test.info().outputPath('alpha-tabs.png') })
    await composer().fill('Draft belonging to Alpha')
    await selectBit('beta')
    await assertOwner('beta', 2)
    await page.screenshot({ path: test.info().outputPath('beta-tabs.png') })
    await selectBit('alpha')
    await assertOwner('alpha', 2)

    // Exercise the actual + route, rather than only restored tabs.
    await expect(composer()).toBeVisible({ timeout: 60_000 })
    await expect(composer()).toHaveText('Draft belonging to Alpha')
    await composer().fill('')

    const main = page
      .locator('[data-tree-group]')
      .filter({ has: page.locator('[data-tree-tab^="session-tile:"]:visible') })

    await main.getByRole('button', { name: 'New session tab', exact: true }).click()
    await assertOwner('alpha', 3)

    const newChat = (await storedTabs()).find(
      tile =>
        tile.workspaceOwnerKey === 'bot:local::alpha' &&
        !tiles.some(original => original.storedSessionId === tile.storedSessionId)
    )!

    expect(newChat).toBeTruthy()
    provider.script('U3-alpharunning', [{ text: ['ALPHA_RUNNING', ' FINISHED'], holdAfterFirstChunk: hold }])
    await composer().fill('U3-alpharunning')
    await composer().press('Enter')
    await expect(page.getByRole('paragraph').filter({ hasText: /^ALPHA_RUNNING$/, visible: true })).toBeVisible({
      timeout: 60_000
    })
    await selectBit('beta')
    await assertOwner('beta', 2)
    hold.open()
    await expect.poll(() => provider.completions.find(c => c.marker === 'U3-alpharunning')?.finished).toBe(true)
    await selectBit('alpha')
    await assertOwner('alpha', 3)
    // Returning to the Bit must restore the side chat we were using, including
    // its reply that finished while another Bit was selected. No extra tab click.
    await expect(page.locator(`[data-tree-tab="session-tile:${newChat.storedSessionId}"]`))
      .toHaveAttribute('aria-selected', 'true')
    await expect(
      page.getByRole('paragraph').filter({ hasText: /^ALPHA_RUNNING FINISHED$/, visible: true })
    ).toBeVisible({
      timeout: 30_000
    })
    await page.screenshot({ path: test.info().outputPath('alpha-three-tabs-background-finished.png') })

    await app.close()
    ;({ app, page } = await launchDesktop(env))
    await waitForAppReady({ app, page, sandbox, cleanup: async () => {} }, 120_000)
    await selectBit('beta')
    await assertOwner('beta', 2)
    await page.locator(`[data-tree-tab="session-tile:${canonical.beta}"]`).click()
    await selectBit('alpha')
    await assertOwner('alpha', 3)
    await visibleChats().last().click({ button: 'right' })
    await page.getByRole('menuitem', { name: /Close all/i }).click()
    await expect(visibleChats()).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'New session tab', exact: true })).toBeVisible()
    expect((await storedTabs()).every(tile => tile.workspaceOwnerKey === 'bot:local::beta')).toBe(true)
    await selectBit('beta')
    await assertOwner('beta', 2)
    await expect(page.getByRole('paragraph').filter({ hasText: /^BETA_HISTORY_0$/, visible: true })).toBeVisible({
      timeout: 60_000
    })
    await page.screenshot({ path: test.info().outputPath('beta-preserved-after-close-alpha.png') })
  } finally {
    hold.open()
    await app.close().catch(() => {})
    await provider.close()
    sandbox.cleanup()
  }
})
