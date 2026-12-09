import type { ReactNode } from 'react'

import { GuideMenu } from './guide-menu'
import { HelpStateProvider } from './help-state'
import { TutorialLayer, TutorialProvider } from './tutorials'

export function HelpShell({ children }: { children: ReactNode }) {
  return (
    <HelpStateProvider>
      <TutorialProvider>
        <GuideMenu>{children}</GuideMenu>
        <TutorialLayer />
      </TutorialProvider>
    </HelpStateProvider>
  )
}
