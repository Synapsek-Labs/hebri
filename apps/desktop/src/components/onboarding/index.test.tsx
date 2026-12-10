import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { $interfaceMode, setInterfaceMode } from '@/store/interface-mode'
import { $desktopOnboarding, type DesktopOnboardingState, type OnboardingContext } from '@/store/onboarding'
import { makeOAuthProvider } from '@/test/oauth-provider'
import type { OAuthProvider } from '@/types/hermes'

import { DesktopOnboardingOverlay, Picker } from '.'

function setProviders(providers: OAuthProvider[]) {
  $desktopOnboarding.set({
    configured: false,
    flow: { status: 'idle' },
    mode: 'oauth',
    providers,
    reason: null,
    requested: false,
    firstRunSkipped: false,
    manual: false,
    localEndpoint: false,
    freeTierReady: false
  } satisfies DesktopOnboardingState)
}

const ctx: OnboardingContext = { requestGateway: async () => undefined as never }

it('leaves installer input and focus available before the gateway connects', () => {
  setProviders([])
  $desktopOnboarding.set({ ...$desktopOnboarding.get(), configured: null })
  render(
    <>
      <button>Install Hebri locally</button>
      <DesktopOnboardingOverlay enabled={false} profile="default" requestGateway={ctx.requestGateway} />
    </>
  )

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.body.style.pointerEvents).not.toBe('none')
  const install = screen.getByRole('button', { name: 'Install Hebri locally' })
  install.focus()
  expect(document.activeElement).toBe(install)
})

afterEach(() => {
  cleanup()
  setInterfaceMode('advanced')

  try {
    window.localStorage.clear()
  } catch {
    // jsdom localStorage should always be present; ignore if not.
  }

  $desktopOnboarding.set({
    configured: null,
    flow: { status: 'idle' },
    mode: 'oauth',
    providers: null,
    reason: null,
    requested: false,
    firstRunSkipped: false,
    manual: false,
    localEndpoint: false,
    freeTierReady: false
  })
})

describe('onboarding Picker', () => {
  it.each(['Use my own API key', 'Run a local model'])('keeps %s available through Advanced setup', label => {
    setProviders([])
    setInterfaceMode('simple')
    render(<Picker ctx={ctx} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use my own provider' }))
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect($interfaceMode.get()).toBe('advanced')
    expect($desktopOnboarding.get().mode).toBe('apikey')
  })
  it('offers two choices and keeps the complete own-provider catalog available', () => {
    setProviders([makeOAuthProvider('anthropic', 'Anthropic Claude'), makeOAuthProvider('nous', 'Nous Portal')])
    render(<Picker ctx={ctx} />)

    expect(screen.getByText('Synapsek Labs')).toBeTruthy()
    expect(screen.queryByText('Nous Portal')).toBeNull()
    expect(screen.queryByText('Fireworks AI')).toBeNull()
    expect(screen.queryByText('Anthropic API Key')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Use my own provider' }))
    fireEvent.click(screen.getByRole('button', { name: 'Other providers' }))

    expect(screen.getByText('Fireworks AI')).toBeTruthy()
    expect(screen.getByText('Anthropic API Key')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Collapse' })).toBeTruthy()
    expect(screen.queryByText('Nous Portal')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to connection choices' }))
    expect(screen.getByRole('button', { name: /Use Synapsek/ })).toBeTruthy()
    expect($desktopOnboarding.get().firstRunSkipped).toBe(false)
  })

  it('keeps Synapsek sign-in in the welcome even without backend OAuth providers', async () => {
    setProviders([])
    const previous = window.hermesDesktop
    const bridge = vi.fn(async () => ({ ok: true as const, value: { state: 'signed_out' as const } }))
    window.hermesDesktop = { ...previous, synapsekAccount: bridge }
    const hash = window.location.hash

    try {
      render(<Picker ctx={ctx} />)
      fireEvent.click(screen.getByRole('button', { name: /Use Synapsek/ }))
      expect(await screen.findByRole('button', { name: 'Sign in and use Synapsek Auto' })).toBeTruthy()
      expect(window.location.hash).toBe(hash)
      expect($desktopOnboarding.get().firstRunSkipped).toBe(false)
      expect($desktopOnboarding.get().configured).toBe(false)
      expect(bridge).toHaveBeenCalledWith('status')
      expect(bridge).not.toHaveBeenCalledWith('signIn')
    } finally {
      window.hermesDesktop = previous
    }
  })

  it('defers setup only in this window and removes the legacy permanent skip', () => {
    setProviders([makeOAuthProvider('nous', 'Nous Portal')])
    render(<Picker ctx={ctx} />)

    const skip = screen.getByRole('button', { name: 'Set up later' })

    fireEvent.click(skip)

    expect($desktopOnboarding.get().firstRunSkipped).toBe(true)
    expect(window.localStorage.getItem('hermes-onboarding-skipped-v1')).toBeNull()
  })

  it('hides "choose later" in manual (add-provider) mode', () => {
    setProviders([makeOAuthProvider('nous', 'Nous Portal')])
    $desktopOnboarding.set({ ...$desktopOnboarding.get(), manual: true })
    render(<Picker ctx={ctx} />)

    expect(screen.queryByRole('button', { name: 'Set up later' })).toBeNull()
  })
})
