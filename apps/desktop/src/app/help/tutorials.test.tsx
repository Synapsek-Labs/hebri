import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $interfaceMode } from '@/store/interface-mode'
import { $activeGatewayProfile } from '@/store/profile'

import { WalkthroughList } from './guide-menu'
import { HelpStateProvider, useHelpState } from './help-state'
import { TutorialLayer, TutorialProvider } from './tutorials'

vi.mock('@/app/chat/right-rail/preview-tour', () => ({ runPreviewTour: vi.fn() }))

function Workspace({ showArtifactTabs }: { showArtifactTabs: boolean }) {
  const route = useLocation()
  const { guided, setGuided } = useHelpState()

  return (
    <>
      <output aria-label="route">{route.pathname + route.search}</output>
      <button onClick={() => setGuided(!guided)} type="button">
        Toggle guided
      </button>
      <WalkthroughList />
      <div data-pane-hidden="">
        <div data-tour="artifact-page">Hidden duplicate</div>
      </div>
      {route.pathname === '/existing-chat' && (
        <div data-tour="composer">
          <textarea aria-label="Draft" data-slot="composer-rich-input" defaultValue="An unsent draft" />
        </div>
      )}
      {route.pathname === '/artifacts' && (
        <section data-tour="artifact-page">
          <h1>Outputs</h1>
          {showArtifactTabs && (
            <button aria-controls="artifact-filters" aria-expanded="false" data-tour="page-tabs">
              Artifact types
            </button>
          )}
        </section>
      )}
      <TutorialLayer />
    </>
  )
}

function mount(showArtifactTabs = true, startRoute = '/help?section=tutorials') {
  return render(
    <MemoryRouter initialEntries={[startRoute]}>
      <HelpStateProvider>
        <TutorialProvider>
          <Workspace showArtifactTabs={showArtifactTabs} />
        </TutorialProvider>
      </HelpStateProvider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  // The DOM simulator has no layout. Supply measurable boxes for walkthrough
  // landmarks, including the (realistically measurable) hidden tab duplicate.
  const original = Element.prototype.getBoundingClientRect
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.closest('[data-tour]') ? new DOMRect(8, 8, 120, 32) : original.call(this)
  })
  localStorage.clear()
  $activeGatewayProfile.set('default')
  $interfaceMode.set('advanced')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Help learning', () => {
  it('offers only explicit starts, pauses and resumes at the saved step, then clears it on completion', async () => {
    const { baseElement } = mount()
    expect(screen.queryByRole('button', { name: 'Exit tutorial' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start Find generated files' }))
    await screen.findByText('Browse artifacts', {}, { timeout: 5000 })
    expect(baseElement.querySelector('.driver-active-element')).toBe(screen.getByText('Outputs').parentElement)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Narrow the list', {}, { timeout: 3000 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Exit tutorial' }))
    await waitFor(() => expect(screen.getByLabelText('route').textContent).toBe('/help?section=tutorials'))
    const resume = screen.getByRole('button', { name: 'Resume Find generated files' })
    expect(resume.textContent).toContain('step 2')
    fireEvent.click(resume)
    await screen.findByText('Narrow the list', {}, { timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await screen.findByText('Browse artifacts', {}, { timeout: 3000 })
    await waitFor(() => expect(baseElement.querySelectorAll('.driver-active-element')).toHaveLength(1))
    const tabs = screen.getByRole('button', { name: 'Artifact types' })
    expect(tabs.getAttribute('aria-expanded')).toBe('false')
    expect(tabs.getAttribute('aria-controls')).toBe('artifact-filters')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Narrow the list', {}, { timeout: 3000 })
    const finish = screen.getByRole('button', { name: 'Finish' })
    // React list updates used to replace this button every animation frame
    // because the stale highlighted page was the filter's parent.
    tabs.append(' ')
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    expect(finish.isConnected).toBe(true)
    fireEvent.click(finish)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Exit tutorial' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Start Find generated files' })).toBeTruthy()
  })

  it('pauses on a missing landmark without displaying or saving that step', async () => {
    mount(false)
    fireEvent.click(screen.getByRole('button', { name: 'Start Find generated files' }))
    await screen.findByText('Browse artifacts', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.queryByText('Narrow the list')).toBeNull()
    await screen.findByText(/guide paused because “Narrow the list”/, {}, { timeout: 5500 })
    expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Start Find generated files' })).toBeTruthy()
    await waitFor(() => expect(screen.getByLabelText('route').textContent).toBe('/help?section=tutorials'))
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(/guide paused because/)).toBeNull()
  }, 10000)

  it('cannot finish with a key or button after the active landmark becomes hidden', async () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Start Find generated files' }))
    await screen.findByText('Browse artifacts', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Narrow the list', {}, { timeout: 3000 })
    const target = screen.getByRole('button', { name: 'Artifact types' })
    target.hidden = true
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    await screen.findByText('Opening “Narrow the list”…')
    fireEvent.keyUp(window, { key: 'ArrowRight' })
    expect(screen.getByLabelText('route').textContent).toBe('/artifacts')
    target.hidden = false
    await waitFor(() => expect(screen.queryByText('Opening “Narrow the list”…')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    await waitFor(() => expect(screen.getByLabelText('route').textContent).toBe('/help?section=tutorials'))
  })

  it('keeps an existing chat draft intact and keyboard focus in the guide', async () => {
    mount(true, '/existing-chat')
    fireEvent.click(screen.getByRole('button', { name: 'Start Write your first message' }))
    await screen.findByText('Write one small request', {}, { timeout: 5000 })
    const next = screen.getByRole('button', { name: 'Next' })
    await waitFor(() => expect(next.ownerDocument.activeElement).toBe(next))
    fireEvent.keyDown(next, { key: 'Tab' })
    expect(next.ownerDocument.activeElement).toBe(screen.getByRole('button', { name: 'Exit tutorial' }))
    fireEvent.click(next)
    await screen.findByText('Send when you are ready', {}, { timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(screen.getByLabelText('route').textContent).toBe('/existing-chat')
    expect((screen.getByRole('textbox', { name: 'Draft' }) as HTMLTextAreaElement).value).toBe('An unsent draft')
  })

  it('clears progress on Skip, dismisses on scope change and gates new starts when disabled', async () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Start Find generated files' }))
    await screen.findByText('Browse artifacts', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('button', { name: 'Exit tutorial' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start Find generated files' }))
    await screen.findByText('Browse artifacts', {}, { timeout: 3000 })
    act(() => $activeGatewayProfile.set('different-bit'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Exit tutorial' })).toBeNull())
    expect(screen.getByLabelText('route').textContent).toBe('/artifacts')
    fireEvent.click(screen.getByRole('button', { name: 'Toggle guided' }))
    expect(screen.queryByRole('button', { name: 'Start Find generated files' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Turn on Guided Mode' }))
    expect(screen.queryByRole('button', { name: 'Exit tutorial' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Start Find generated files' })).toBeTruthy()
  })

  it('isolates saved progress across an A to B to A Bit switch', async () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Start Find generated files' }))
    await screen.findByText('Browse artifacts', {}, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Narrow the list', {}, { timeout: 3000 })
    act(() => $activeGatewayProfile.set('second-bit'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Exit tutorial' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Start Find generated files' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Toggle guided' }))
    act(() => $activeGatewayProfile.set('default'))
    fireEvent.click(screen.getByRole('button', { name: 'Resume Find generated files' }))
    await screen.findByText('Narrow the list', {}, { timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
  })
})
