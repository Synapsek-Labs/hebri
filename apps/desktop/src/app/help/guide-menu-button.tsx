import { createContext, useContext } from 'react'

import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
export const OpenGuide = createContext<((trigger: HTMLButtonElement) => void) | null>(null)

export function GuideMenuButton({ overlay = false }: { overlay?: boolean }) {
  const open = useContext(OpenGuide)

  if (!open) {
    return null
  }

  return (
    <Button
      aria-haspopup="dialog"
      className={overlay ? undefined : 'in-[body:has([data-guide-overlay])]:hidden'}
      data-guide-menu=""
      data-guide-overlay={overlay ? '' : undefined}
      onClick={event => open(event.currentTarget)}
      size="sm"
      type="button"
      variant="ghost"
    >
      <Codicon name="question" /> Guide me
    </Button>
  )
}
