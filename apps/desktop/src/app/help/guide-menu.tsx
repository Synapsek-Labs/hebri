import { useStore } from '@nanostores/react'
import { createContext, lazy, type ReactNode, Suspense, useContext, useRef } from 'react'

import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

import { useHelpState } from './help-state'
import { tutorials } from './tutorial-library'
import { useTutorial } from './tutorials'

const GuideQuestions = lazy(async () => ({ default: (await import('./guide-questions')).GuideQuestions }))
const OpenGuide = createContext<((trigger: HTMLButtonElement) => void) | null>(null)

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

export function WalkthroughList({ onChoose }: { onChoose?: (id: string) => void }) {
  const { enabled, progress, start } = useTutorial()
  const { setGuided } = useHelpState()

  if (!enabled) {
    return <Button onClick={() => setGuided(true)}>Turn on Guided Mode</Button>
  }

  return (
    <div className="flex flex-col gap-2">
      {tutorials.map(tutorial => {
        const index = progress(tutorial.id)
        const label = `${index ? 'Resume' : 'Start'} ${tutorial.title}`

        return (
          <Button
            aria-label={label}
            className="h-auto justify-start whitespace-normal text-left"
            key={tutorial.id}
            onClick={() => (onChoose ?? start)(tutorial.id)}
            variant="outline"
          >
            {tutorial.title}
            {index ? ` · Resume at step ${index + 1}` : ''}
          </Button>
        )
      })}
    </div>
  )
}

export function GuideMenu({ children }: { children?: ReactNode }) {
  const launching = useRef(false)
  const invoker = useRef<HTMLButtonElement | null>(null)
  const { start, pausedStep, leaveStep } = useTutorial()
  const { guided, setGuided, guideOpen } = useHelpState()
  const open = useStore(guideOpen)
  const pausedTutorial = pausedStep && tutorials.find(item => item.id === pausedStep.tutorialId)

  function launch(id: string) {
    launching.current = true
    guideOpen.set(false)
    start(id)
  }

  return (
    <OpenGuide.Provider
      value={button => {
        invoker.current = button
        guideOpen.set(true)
      }}
    >
      {children ?? <GuideMenuButton />}
      <Dialog onOpenChange={value => guideOpen.set(value)} open={open}>
        <Suspense
          fallback={
            <span className="sr-only" role="status">
              Opening Guide Me…
            </span>
          }
        >
          <DialogContent
            onCloseAutoFocus={event => {
              event.preventDefault()
              if (!launching.current) {
                const visibleOverlay = document.querySelector<HTMLButtonElement>('[data-guide-overlay]')
                const target =
                  visibleOverlay ??
                  (invoker.current?.isConnected
                    ? invoker.current
                    : document.querySelector<HTMLButtonElement>('[data-guide-menu]'))
                target?.focus({ preventScroll: true })
              }
              launching.current = false
            }}
          >
            <DialogHeader>
              <DialogTitle>Guide Me</DialogTitle>
              <DialogDescription>
                Ask about this section or start a walkthrough. Built-in guidance is in English and uses no model tokens.
              </DialogDescription>
            </DialogHeader>
            <GuideQuestions />
            {pausedStep && pausedTutorial && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-full text-sm">
                  Paused at step {pausedStep.stepIndex + 1} of {pausedTutorial.title}.
                </span>
                <Button onClick={() => launch(pausedTutorial.id)} size="sm" type="button">
                  Resume walkthrough
                </Button>
                <Button onClick={leaveStep} size="sm" type="button" variant="ghost">
                  Back to section help
                </Button>
              </div>
            )}
            <h3 className="font-medium">Walkthroughs</h3>
            <WalkthroughList onChoose={launch} />
            <label className="flex items-center gap-2 text-sm">
              <input checked={guided} onChange={event => setGuided(event.target.checked)} type="checkbox" />
              Enable walkthroughs for this Bit
            </label>
          </DialogContent>
        </Suspense>
      </Dialog>
    </OpenGuide.Provider>
  )
}
