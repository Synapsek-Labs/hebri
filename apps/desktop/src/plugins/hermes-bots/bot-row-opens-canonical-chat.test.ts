/** Bit navigation restores the last owned tab without redefining canonical identity. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RosterRow } from './types'

const { openBotCanonicalChat, prepareBotSource } = vi.hoisted(() => ({
  openBotCanonicalChat: vi.fn(),
  prepareBotSource: vi.fn()
}))

vi.mock('./canonical-chat', () => ({
  CANONICAL_CHAT_TITLE: 'Bot Chat',
  ensureBotMetadata: vi.fn(async () => ({})),
  notifyBotOpenFailure: vi.fn(),
  openBotCanonicalChat,
  prepareBotSource,
  PROFILE_SESSION_LIST_LIMIT: 200
}))

const { host } = await import('@hermes/plugin-sdk')
const { $openBotChat, $selectedBot } = await import('./bot-state')
const { openRosterBot, trackInboundActivity } = await import('./roster-actions')
const { $selectedStoredSessionId } = await import('@/store/session')

const bot = { connectionId: 'local', name: 'alpha' } as RosterRow

beforeEach(() => {
  vi.clearAllMocks()
  prepareBotSource.mockResolvedValue(undefined)
  openBotCanonicalChat.mockResolvedValue({ openedId: 'bot-chat-tip', registryId: 'bot-chat' })
  $openBotChat.set(null)
  $selectedBot.set('')
})

describe('a row click restores owned tabs and falls back to the canonical registry', () => {
  const canonicalBot = {
    ...bot,
    canonical_session: { id: 'bot-chat', resolved_id: 'bot-chat-tip' }
  } as RosterRow

  afterEach(() => {
    // @ts-expect-error — restore the harness default (no focus verb).
    delete host.focusOpenWorkspaceSession
  })

  it('fronts an open Bot Chat tab without a registry round-trip', async () => {
    const focus = vi.fn(() => 'bot-chat-tip')

    host.focusOpenWorkspaceSession = focus as never

    await expect(openRosterBot(canonicalBot)).resolves.toBe(true)

    expect(focus).toHaveBeenCalledWith('bot:alpha', expect.any(Function))
    expect(openBotCanonicalChat).not.toHaveBeenCalled()
    expect($openBotChat.get()).toEqual({
      key: 'local::alpha',
      openedRegistryId: 'bot-chat',
      openedSessionId: 'bot-chat-tip'
    })
  })

  it('fronting a busy, already-open Bot Chat refreshes its transcript in place', async () => {
    // The front is presentation-only: the pane keeps whatever transcript it
    // last painted, which can predate rows the bot wrote while the user was
    // elsewhere (a cron delivery, a teammate's message_agent, another bot's
    // turn). Fronting must force a registry open so forceResume re-pulls the
    // latest rows instead of leaving a stale snapshot until the next turn
    // (#99393 class; #95600 only covered the not-yet-open path).
    host.focusOpenWorkspaceSession = vi.fn(() => 'bot-chat-tip') as never
    $selectedStoredSessionId.set('bot-chat-tip')
    const busy = vi.spyOn(host.state.busy, 'get').mockReturnValue(true)

    try {
      await expect(openRosterBot(canonicalBot)).resolves.toBe(true)

      expect(openBotCanonicalChat).toHaveBeenCalledWith(canonicalBot, expect.any(Function))
    } finally {
      busy.mockRestore()
      $selectedStoredSessionId.set(null)
    }
  })

  it('restores a side thread without reopening or claiming the canonical chat', async () => {
    // Returning to a Bit preserves the last focused side session.
    host.focusOpenWorkspaceSession = vi.fn(() => 'side-thread') as never

    await expect(openRosterBot(canonicalBot)).resolves.toBe(true)

    expect(openBotCanonicalChat).not.toHaveBeenCalled()
    expect($openBotChat.get()).toBeNull()
  })

  it('a failed open records no claim', async () => {
    host.focusOpenWorkspaceSession = vi.fn(() => null) as never
    openBotCanonicalChat.mockRejectedValueOnce(new Error('gateway away'))

    await expect(openRosterBot(bot)).resolves.toBe(false)

    expect($openBotChat.get()).toBeNull()
  })
})

describe('the open Bot Chat follows its session on the gateway', () => {
  // The roster poll is the only signal for turns that never reach this
  // window's stream (cron bot-chat deliveries, message_agent, group rounds).
  // When the FOCUSED chat's canonical session moves, it re-resolves so the pane
  // repaints from the gateway instead of waiting for a restart (#99393).
  const activeBot = (lastActive: number) =>
    ({
      connectionId: 'local',
      name: 'alpha',
      canonical_session: { id: 'bot-chat', resolved_id: 'bot-chat-tip', last_active: lastActive }
    }) as RosterRow

  it('re-opens the focused Bot Chat when its canonical session advances', () => {
    $selectedBot.set('alpha')
    $selectedStoredSessionId.set('bot-chat-tip')
    trackInboundActivity([activeBot(100)]) // seeds the watermark

    trackInboundActivity([activeBot(200)])

    expect(openBotCanonicalChat).toHaveBeenCalledTimes(1)
    $selectedStoredSessionId.set(null)
  })

  it('leaves the center alone when the Bot Chat is not what is focused', () => {
    $selectedBot.set('alpha')
    $selectedStoredSessionId.set('some-group-room')
    trackInboundActivity([activeBot(300)])

    trackInboundActivity([activeBot(400)])

    expect(openBotCanonicalChat).not.toHaveBeenCalled()
    $selectedStoredSessionId.set(null)
  })

  it('does not re-open a focused Bot Chat from roster activity while its turn is busy', () => {
    $selectedBot.set('alpha')
    $selectedStoredSessionId.set('bot-chat-tip')
    const busy = vi.spyOn(host.state.busy, 'get').mockReturnValue(true)

    try {
      trackInboundActivity([activeBot(500)])
      trackInboundActivity([activeBot(600)])

      expect(openBotCanonicalChat).not.toHaveBeenCalled()
    } finally {
      busy.mockRestore()
      $selectedStoredSessionId.set(null)
    }
  })
})
