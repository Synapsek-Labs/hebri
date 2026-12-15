import { host } from '@hermes/plugin-sdk'
/** Integration across roster navigation and the real owner-scoped tile store. */
import { afterEach, expect, it, vi } from 'vitest'

import { findGroupOfPane, group } from '@/components/pane-shell/tree/model'
import { $layoutTree } from '@/components/pane-shell/tree/store'
import { forgetActivePane, rememberActivePane, workspaceScopeKey } from '@/components/pane-shell/workspace-scope'
import type { RosterRow } from '@/plugins/hermes-bots/types'
import { $selectedStoredSessionId } from '@/store/session'
import { $sessionTiles, focusWorkspaceOwnerSessionTile, openSessionTile } from '@/store/session-states'

const { openBotCanonicalChat } = vi.hoisted(() => ({ openBotCanonicalChat: vi.fn(async (_bot: unknown) => ({})) }))
vi.mock('@/plugins/hermes-bots/canonical-chat', () => ({
  CANONICAL_CHAT_TITLE: 'Bot Chat',
  ensureBotMetadata: vi.fn(async () => ({})),
  notifyBotOpenFailure: vi.fn(),
  openBotCanonicalChat,
  prepareBotSource: vi.fn(async () => undefined),
  PROFILE_SESSION_LIST_LIMIT: 200
}))
const { openRosterBot } = await import('@/plugins/hermes-bots/roster-actions')
const { $openBotChat, $selectedBot } = await import('@/plugins/hermes-bots/bot-state')

const canonicalBot = {
  connectionId: 'local',
  name: 'alpha',
  canonical_session: { id: 'bot-chat', resolved_id: 'bot-chat-tip' }
} as RosterRow

const originalFocus = host.focusOpenWorkspaceSession
afterEach(() => {
  host.focusOpenWorkspaceSession = originalFocus
  $openBotChat.set(null)
  $selectedBot.set('')
})
it('switches A to B to A through the real tile store and restores A’s last-used side chat', async () => {
  const secondBot = { connectionId: 'local', name: 'beta', canonical_session: { id: 'beta-chat' } } as RosterRow
  const previousTree = $layoutTree.get()
  const previousTiles = $sessionTiles.get()
  host.focusOpenWorkspaceSession = focusWorkspaceOwnerSessionTile

  try {
    $sessionTiles.set([])

    for (const [id, owner] of [
      ['bot-chat-tip', 'bot:alpha'],
      ['side-thread', 'bot:alpha'],
      ['beta-chat', 'bot:beta']
    ]) {
      openSessionTile(id, 'center', 'workspace', undefined, { workspaceMode: 'bots', workspaceOwnerKey: owner })
    }

    $layoutTree.set(
      group(['workspace', 'session-tile:bot-chat-tip', 'session-tile:side-thread', 'session-tile:beta-chat'], {
        active: 'workspace',
        id: 'main'
      })
    )
    rememberActivePane(workspaceScopeKey('bots', 'bot:alpha'), 'session-tile:side-thread')
    await openRosterBot(canonicalBot)
    await openRosterBot(secondBot)
    await openRosterBot(canonicalBot)
    // Tile focus lives in the layout; selectedStoredSessionId is the main pane.
    expect(findGroupOfPane($layoutTree.get()!, 'session-tile:side-thread')?.active).toBe('session-tile:side-thread')
    expect($openBotChat.get()).toBeNull()
    // B's canonical tab may refresh; returning to A must not open its canonical chat.
    expect(openBotCanonicalChat.mock.calls.map(call => call[0])).toEqual([secondBot])
    expect($sessionTiles.get().map(tile => tile.storedSessionId)).toEqual(['bot-chat-tip', 'side-thread', 'beta-chat'])
  } finally {
    for (const owner of ['bot:alpha', 'bot:beta']) {
      forgetActivePane(workspaceScopeKey('bots', owner))
    }

    $layoutTree.set(previousTree)
    $sessionTiles.set(previousTiles)
    $selectedStoredSessionId.set(null)
  }
})
