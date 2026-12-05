import type { ReactNode } from 'react'

import { HelpStateProvider } from './help-state'
import { TutorialLayer, TutorialProvider } from './tutorials'

export function HelpShell({ children }: { children: ReactNode }) {
  return (
    <HelpStateProvider>
      <TutorialProvider>
        {children}
        <TutorialLayer />
      </TutorialProvider>
    </HelpStateProvider>
  )
}
