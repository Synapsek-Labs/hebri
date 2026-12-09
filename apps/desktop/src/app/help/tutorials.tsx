import { createContext, type ReactNode, useContext, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { appViewForPath, navigateToWorkspacePage, routeSessionId, syncWorkspaceRoute } from '@/app/routes'
import { revealTreePane } from '@/components/pane-shell/tree/store'
import { Button } from '@/components/ui/button'
import { helpStorageKey } from '@/lib/help-storage'
import { readJson, writeJson } from '@/lib/storage'
import { revealNarrowPane } from '@/store/layout'

import { useHelpState } from './help-state'
import { tutorials } from './tutorial-library'

type HelpTutorial = (typeof tutorials)[number]

export interface WalkthroughPosition {
  tutorialId: string
  stepIndex: number
}

interface GuideControls {
  enabled: boolean
  active: boolean
  error: string
  waiting: string
  pausedStep?: WalkthroughPosition
  leaveStep: () => void
  dismiss: () => void
  start: (id: string) => void
  progress: (id: string) => number
}

const TutorialContext = createContext<GuideControls>({
  active: false,
  enabled: false,
  error: '',
  waiting: '',
  leaveStep: () => {},
  dismiss: () => {},
  progress: () => 0,
  start: () => {}
})

export const useTutorial = () => useContext(TutorialContext)

function progressKey(scope: string, id: string) {
  return helpStorageKey(scope, `tutorial:${id}`)
}

function lastStep(scope: string, tutorial: HelpTutorial) {
  const index = readJson<unknown>(progressKey(scope, tutorial.id))

  return typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < tutorial.steps.length ? index : 0
}

export function TutorialProvider({ children }: { children: ReactNode }) {
  const { guided, scope, guideOpen } = useHelpState()
  const navigate = useNavigate()
  const location = useLocation()
  const [active, setActive] = useState(false)
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState('')
  const [paused, setPaused] = useState<(WalkthroughPosition & { route: string; origin: string; scope: string })>()
  const generation = useRef(Symbol())
  const stopOwned = useRef<null | (() => void)>(null)
  const currentRoute = useRef(location.pathname + location.search + location.hash)
  const pendingRoute = useRef<string | null>(null)
  const route = location.pathname + location.search + location.hash
  const pausedStep = guided && paused?.scope === scope && paused.route === route ? paused : undefined

  useLayoutEffect(() => {
    currentRoute.current = route
    pendingRoute.current = null
    setPaused(previous => previous?.route === route ? previous : undefined)
  }, [route])

  useLayoutEffect(() => {
    setActive(false)
    setError('')
    setWaiting('')
    setPaused(undefined)

    return () => {
      // Fence both a pending lazy import and a running tour. A scope switch
      // must never navigate back into the previous Bit's session.
      generation.current = Symbol()
      stopOwned.current?.()
      stopOwned.current = null
    }
  }, [guided, scope])

  async function start(id: string) {
    const tutorial = tutorials.find(item => item.id === id)

    if (!guided || !tutorial) {
      return
    }

    const ticket = Symbol()
    generation.current = ticket
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null

    stopOwned.current?.()
    stopOwned.current = null
    setError('')
    setWaiting('')
    const stillCurrent = () => ticket === generation.current

    try {
      const tour = await import('@/lib/tour')

      if (!stillCurrent()) {
        return
      }

      if (tour.isTourActive()) {
        setActive(false)
        setError('Finish the current walkthrough before starting another.')

        return
      }

      const key = progressKey(scope, tutorial.id)
      const resumed = pausedStep?.tutorialId === id ? pausedStep : undefined
      const startRoute = resumed?.origin ?? currentRoute.current
      let askingAboutStep = false
      setPaused(undefined)

      const steps =
        tutorial.id === 'first-chat' && routeSessionId(startRoute)
          ? tutorial.steps.map(step => ({ ...step, navigate: startRoute }))
          : tutorial.steps

      const action = { kind: 'start' as const, startAt: resumed?.stepIndex ?? lastStep(scope, tutorial), steps }

      const running = tour.runTour(action, 'app', {
        controls: {
          disableActiveInteraction: true,
          doneBtnText: 'Finish',
          nextBtnText: 'Next',
          prevBtnText: 'Back',
          onPopoverRender: (popover, { driver }) => {
            popover.wrapper.classList.add('lab-guided-step')
            popover.wrapper.setAttribute('aria-modal', 'true')
            popover.closeButton.setAttribute('aria-label', 'Exit tutorial')
            popover.closeButton.title = 'Exit tutorial and save your place'

            // driver includes the highlighted workspace control in its tab
            // order. This walkthrough demonstrates it without operating it.
            popover.wrapper.onkeydown = event => {
              if (event.key !== 'Tab') {
                return
              }

              const buttons = Array.from(popover.wrapper.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
              const position = buttons.indexOf(document.activeElement as HTMLButtonElement)
              const next = (position + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length
              event.preventDefault()
              event.stopPropagation()
              buttons[next]?.focus()
            }

            queueMicrotask(() => {
              if (popover.wrapper.isConnected) {
                popover.nextButton.focus({ preventScroll: true })
              }
            })

            if (popover.footerButtons.querySelector('[data-help-skip]')) {
              return
            }

            const skip = popover.footerButtons.ownerDocument.createElement('button')
            const ask = popover.footerButtons.ownerDocument.createElement('button')
            ask.type = 'button'
            ask.textContent = 'Ask about this step'
            ask.className = 'driver-popover-footer-btn'
            ask.onclick = () => {
              const stepIndex = driver.getActiveIndex()
              if (!stillCurrent() || stepIndex === undefined) {return}
              askingAboutStep = true
              setPaused({ tutorialId: id, stepIndex, route: currentRoute.current, origin: startRoute, scope })
              driver.destroy()
              guideOpen.set(true)
            }

            skip.type = 'button'
            skip.textContent = 'Skip'
            skip.dataset.helpSkip = ''
            skip.className = 'driver-popover-footer-btn'
            skip.title = 'Skip the rest of this tutorial'

            skip.onclick = () => {
              if (stillCurrent()) {
                writeJson(key, null)
              }

              driver.destroy()
            }

            popover.footerButtons.prepend(ask, skip)
          }
        },
        host: {
          currentRoute: () => currentRoute.current,
          returnRoute: startRoute,
          navigate: to => {
            if (!stillCurrent() || askingAboutStep) {
              return
            }

            const narrowPane =
              document.querySelector<HTMLElement>('[data-narrow-overlay-tab][aria-selected="true"]')?.dataset
                .narrowOverlayTab ??
              document.querySelector<HTMLElement>('[data-pane-overlay][data-pane-host]')?.dataset.paneHost

            if (narrowPane) {
              revealNarrowPane(narrowPane, 'close')
            }

            if (to !== currentRoute.current || (pendingRoute.current !== null && to !== pendingRoute.current)) {
              pendingRoute.current = to
              navigateToWorkspacePage(navigate, to)
            } else {
              syncWorkspaceRoute(to)
            }

            if (appViewForPath(to) === 'chat') {
              revealTreePane('workspace')
            }
          },
          revealPane: pane => {
            if (stillCurrent() && (pane === 'hermes-bots:pane' || pane === 'sessions')) {
              revealTreePane(pane)
              revealNarrowPane(pane, 'open')
            }
          },
          onUnavailable: step => {
            if (stillCurrent()) {
              setError(
                `The guide paused because “${step.title}” isn’t visible in this layout. Open that area, then start the walkthrough again.`
              )
            }
          },
          onWaiting: step => {
            if (stillCurrent()) {
              setWaiting(step.title ?? tutorial.title)
            }
          },
          onStep: index => {
            if (stillCurrent()) {
              setWaiting('')
              writeJson(key, index)
            }
          },
          onComplete: () => {
            if (stillCurrent()) {
              writeJson(key, null)
            }
          },
          onEnd: () => {
            if (!stillCurrent()) {
              return
            }

            stopOwned.current = null
            setActive(false)
            setWaiting('')
            requestAnimationFrame(() => {
              if (!askingAboutStep && stillCurrent() && document.activeElement === document.body) {
                const returnTo =
                  trigger?.isConnected && trigger !== document.body
                    ? trigger
                    : document.querySelector<HTMLButtonElement>('[data-guide-menu]')

                returnTo?.focus({ preventScroll: true })
              }
            })
          }
        }
      })

      if (tour.isTourActive()) {
        stopOwned.current = () => {
          void tour.stopTour()
        }
      }

      const result = await running

      if (!stillCurrent()) {
        return
      }

      if (!result.success) {
        throw new Error('Walkthrough unavailable')
      }

      setActive(tour.isTourActive())
    } catch {
      if (stillCurrent()) {
        stopOwned.current?.()
        setWaiting('')
        setError('This walkthrough could not open. Close other dialogs and try again.')
        setActive(false)
      }
    }
  }

  return (
    <TutorialContext.Provider
      value={{
        active,
        enabled: guided,
        error,
        waiting,
        pausedStep: pausedStep && { tutorialId: pausedStep.tutorialId, stepIndex: pausedStep.stepIndex },
        leaveStep: () => setPaused(undefined),
        dismiss: () => {
          stopOwned.current?.()
          setError('')
        },
        start,
        progress: id => {
          const tutorial = tutorials.find(item => item.id === id)

          return tutorial ? lastStep(scope, tutorial) : 0
        }
      }}
    >
      {children}
    </TutorialContext.Provider>
  )
}

/** The existing driver.js tour host paints the anchored UI in the active window. */
export function TutorialLayer() {
  const { dismiss, error, waiting } = useTutorial()
  const cancel = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (waiting) {
      cancel.current?.focus({ preventScroll: true })
    }
  }, [waiting])

  return waiting || error ? (
    <div className="lab-guide-status fixed bottom-12 left-3 z-[10000] max-w-xs space-y-2 rounded bg-background p-3 text-sm shadow-nous">
      <p role="status">{waiting ? `Opening “${waiting}”…` : error}</p>
      <Button
        onClick={dismiss}
        onKeyDown={event => {
          if (waiting && event.key === 'Tab') {
            event.preventDefault()
            event.stopPropagation()
          }
        }}
        ref={cancel}
        size="sm"
        type="button"
        variant="outline"
      >
        {waiting ? 'Exit tutorial' : 'Dismiss'}
      </Button>
    </div>
  ) : null
}
