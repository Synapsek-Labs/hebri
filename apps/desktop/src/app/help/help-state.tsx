import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'
import { createContext, type ReactNode, useContext, useMemo } from 'react'

import { helpScope, helpStorageKey } from '@/lib/help-storage'
import { persistBoolean, storedBoolean } from '@/lib/storage'
import { $activeConnectionId } from '@/store/connections'
import { $activeGatewayProfile } from '@/store/profile'

function makeHelpState(scope: string) {
  const key = helpStorageKey(scope, 'guided')
  const guided = atom(storedBoolean(key, true))

  return {
    scope,
    guided,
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

  return <HelpContext.Provider value={session}>{children}</HelpContext.Provider>
}

export function useHelpState() {
  const session = useContext(HelpContext)
  const guided = useStore(session?.guided ?? inactive)

  return { guided, scope: session?.scope ?? '', setGuided: session?.setGuided ?? ignorePreference }
}
