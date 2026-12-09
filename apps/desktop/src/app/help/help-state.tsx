import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'
import { createContext, type ReactNode, useContext, useLayoutEffect, useMemo } from 'react'

import { helpScope, helpStorageKey } from '@/lib/help-storage'
import { persistBoolean, storedBoolean } from '@/lib/storage'
import { $activeConnectionId } from '@/store/connections'
import { $activeGatewayProfile } from '@/store/profile'

export interface GuideExchange {
  id: string
  question: string
  local: { text: string; covered: boolean; topic?: string }
  model?: string
  status?: 'pending' | 'failed'
}

function makeConversation() {
  return { draft: atom(''), turns: atom<GuideExchange[]>([]), request: null as AbortController | null }
}

function makeHelpState(scope: string) {
  const key = helpStorageKey(scope, 'guided')
  const guided = atom(storedBoolean(key, true))
  // Only the walkthrough preference is persisted. Conversations belong to this renderer and owner.
  const conversations = new Map<string, ReturnType<typeof makeConversation>>()

  return {
    scope,
    guided,
    guideOpen: atom(false),
    conversation(section: string) {
      const existing = conversations.get(section)

      if (existing) {
        return existing
      }

      const thread = makeConversation()
      conversations.set(section, thread)

      return thread
    },
    cancelRequests() {
      for (const thread of conversations.values()) {
        thread.request?.abort()
      }
    },
    isCurrentOwner: () => scope === helpScope($activeConnectionId.get(), $activeGatewayProfile.get()),
    setGuided(value: boolean) {
      guided.set(value)
      persistBoolean(key, value)
    }
  }
}

const HelpContext = createContext<ReturnType<typeof makeHelpState> | null>(null)
const inactive = atom(false)

const ignorePreference = () => {}

export function HelpStateProvider({ children }: { children: ReactNode }) {
  const connection = useStore($activeConnectionId)
  const profile = useStore($activeGatewayProfile)
  const scope = helpScope(connection, profile)
  const session = useMemo(() => makeHelpState(scope), [scope])
  useLayoutEffect(() => () => session.cancelRequests(), [session])

  return <HelpContext.Provider value={session}>{children}</HelpContext.Provider>
}

export function useHelpState() {
  const session = useContext(HelpContext)
  const guided = useStore(session?.guided ?? inactive)

  return {
    guided,
    scope: session?.scope ?? '',
    guideOpen: session?.guideOpen ?? inactive,
    setGuided: session?.setGuided ?? ignorePreference
  }
}

export function useGuideSession() {
  const session = useContext(HelpContext)

  if (!session) {
    throw new Error('Guide questions require a HelpStateProvider')
  }

  return session
}
