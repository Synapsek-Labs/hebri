import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Link, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { $activeGatewayProfile } from '@/store/profile'

import { GuideMenu } from './guide-menu'
import { GuideMenuButton } from './guide-menu-button'
import { askGuideModel } from './guide-model'
import { GuideQuestions } from './guide-questions'
import { HelpStateProvider } from './help-state'

vi.mock('./guide-model', () => ({ askGuideModel: vi.fn() }))

function workspace(help: ReactNode = <GuideQuestions />) {
  return render(
    <MemoryRouter initialEntries={['/capabilities?tab=skills']}>
      <HelpStateProvider>
        <Link to="/artifacts">Inspect outputs</Link>
        <Link to="/capabilities?tab=skills">Inspect skills</Link>
        <textarea aria-label="Chat draft" defaultValue="Unsent chat text" />
        {help}
      </HelpStateProvider>
    </MemoryRouter>
  )
}

const field = () => screen.getByRole('textbox', { name: 'Ask about this section' })
const log = () => screen.getByRole('log', { name: 'Guide Me conversation' })
const consent = () => screen.queryByRole('button', { name: 'Ask configured model once' })

function ask(question: string) {
  fireEvent.change(field(), { target: { value: question } })
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
}

beforeEach(() => {
  localStorage.clear()
  $activeGatewayProfile.set('default')
  vi.mocked(askGuideModel).mockReset()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('answers the same local question for two sections and remembers the subject of a follow-up', () => {
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected network request'))
  workspace()
  const question = 'What can I do here?'
  ask(question)
  expect(log().textContent).toMatch(/skill/i)
  const followUp = 'What happens if I enable it?'
  ask(followUp)
  expect(log().textContent?.split(followUp).at(-1)).toMatch(/skill/i)
  expect(consent()).toBeNull()

  fireEvent.click(screen.getByRole('link', { name: 'Inspect outputs' }))
  expect(log().textContent).not.toContain(followUp)
  ask(question)
  expect(log().textContent).toMatch(/artifact|output|file/i)
  expect(consent()).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Inspect skills' }))
  expect(log().textContent).toContain(followUp)
  expect(network).not.toHaveBeenCalled()
  expect(askGuideModel).not.toHaveBeenCalled()
})

it('requires a new decision for each model question and isolates late completions across sections and Bits', async () => {
  let resolveAnswer!: (value: string) => void
  const provider = vi.mocked(askGuideModel).mockImplementation(
    () =>
      new Promise<string>(resolve => {
        resolveAnswer = resolve
      })
  )
  workspace()
  ask('Can Hebri calibrate thermal spectrometers?')
  const first = await screen.findByRole('button', { name: 'Ask configured model once' })
  expect(provider).not.toHaveBeenCalled()
  fireEvent.click(first)
  fireEvent.click(first)
  await waitFor(() => expect(provider).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByRole('link', { name: 'Inspect outputs' }))
  await act(async () => {
    resolveAnswer('Delayed Skills result')
  })
  expect(log().textContent).not.toContain('Delayed Skills result')

  ask('Can Hebri calibrate thermal cameras?')
  const second = await screen.findByRole('button', { name: 'Ask configured model once' })
  expect(provider).toHaveBeenCalledTimes(1)
  fireEvent.click(second)
  await waitFor(() => expect(provider).toHaveBeenCalledTimes(2))
  act(() => $activeGatewayProfile.set('another-bit'))
  await act(async () => {
    resolveAnswer('Delayed reply for the previous Bit')
  })
  expect(log().textContent).not.toContain('Delayed reply')
  expect(log().textContent).not.toContain('thermal cameras')
})

it('opens questions directly from Guide me and preserves unsent help and chat drafts through dismissal', async () => {
  workspace(
    <GuideMenu>
      <GuideMenuButton />
    </GuideMenu>
  )
  fireEvent.click(screen.getByRole('button', { name: 'Guide me' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(await within(dialog).findByRole('textbox', { name: 'Ask about this section' }), {
    target: { value: 'An unsent help question' }
  })
  fireEvent.keyDown(dialog, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect((screen.getByRole('textbox', { name: 'Chat draft' }) as HTMLTextAreaElement).value).toBe('Unsent chat text')
  fireEvent.click(screen.getByRole('button', { name: 'Guide me' }))
  const reopened = await screen.findByRole('textbox', { name: 'Ask about this section' })
  expect((reopened as HTMLInputElement).value).toBe('An unsent help question')
  expect(askGuideModel).not.toHaveBeenCalled()
  expect(JSON.stringify(localStorage)).not.toContain('An unsent help question')
})
