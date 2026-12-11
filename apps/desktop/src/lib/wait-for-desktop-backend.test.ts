import { afterEach, expect, it, vi } from 'vitest'

import type { DesktopBootstrapEvent, DesktopBootstrapState } from '@/global'

import { INSTALL_WAIT_TIMEOUT_MS, waitForDesktopBackend } from './wait-for-desktop-backend'
import { BACKEND_BOOT_WAIT_TIMEOUT_MS } from './with-timeout'

afterEach(() => vi.useRealTimers())

it('allows setup choice and a progressing install longer than 30 minutes, then connects without Retry', async () => {
  vi.useFakeTimers()
  let emit!: (event: DesktopBootstrapEvent) => void
  let ready!: (value: string) => void
  let snapshot!: (state: DesktopBootstrapState) => void
  const off = vi.fn()

  const wait = waitForDesktopBackend(
    () =>
      new Promise<string>(resolve => {
        ready = resolve
      }),
    {
      onBootstrapEvent: listener => {
        emit = listener

        return off
      },
      getBootstrapState: () =>
        new Promise(resolve => {
          snapshot = resolve
        })
    },
    new AbortController().signal
  )

  const settled = vi.fn()
  void wait.then(settled, settled)
  emit({ type: 'setup-choice', active: true })
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  emit({ type: 'manifest', stages: [], protocolVersion: 1 })
  emit({ type: 'stage', name: 'dependencies', state: 'running' })
  await vi.advanceTimersByTimeAsync(20 * 60_000)
  emit({ type: 'stage', name: 'dependencies', state: 'succeeded' })
  emit({ type: 'stage', name: 'node-deps', state: 'running' })
  await vi.advanceTimersByTimeAsync(20 * 60_000)
  expect(settled).not.toHaveBeenCalled()
  emit({ type: 'complete', marker: {} })
  emit({ type: 'stage', name: 'node-deps', state: 'succeeded' })
  snapshot({ active: true } as DesktopBootstrapState)
  await vi.advanceTimersByTimeAsync(BACKEND_BOOT_WAIT_TIMEOUT_MS - 1)
  ready('healthy authenticated backend')
  await expect(wait).resolves.toBe('healthy authenticated backend')
  expect(off).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('renews a reloaded install on new output from its running stage and times out a stalled download', async () => {
  vi.useFakeTimers()
  let emit!: (event: DesktopBootstrapEvent) => void
  const wait = waitForDesktopBackend(
    () => new Promise(() => {}),
    {
      getBootstrapState: async () => ({
        active: true,
        manifest: null,
        stages: { 'node-deps': { state: 'running', durationMs: null, startedAt: 0, json: null, error: null } },
        error: null,
        log: [],
        startedAt: 0,
        completedAt: null,
        setupChoice: null,
        unsupportedPlatform: null
      }),
      onBootstrapEvent: listener => {
        emit = listener
        return vi.fn()
      }
    },
    new AbortController().signal
  )
  const rejected = vi.fn()
  void wait.catch(rejected)
  // This log arrives before the snapshot and must not suppress it.
  emit({ type: 'log', stage: 'node-deps', line: 'starting npm' })
  await vi.advanceTimersByTimeAsync(INSTALL_WAIT_TIMEOUT_MS - 1)
  emit({ type: 'log', stage: 'node-deps', line: 'waiting for registry' })
  emit({ type: 'log', stage: 'node-deps', line: 'downloading Chromium' })
  await vi.advanceTimersByTimeAsync(INSTALL_WAIT_TIMEOUT_MS - 1)
  expect(rejected).not.toHaveBeenCalled()
  emit({ type: 'stage', name: 'node-deps', state: 'running' })
  emit({ type: 'log', stage: 'node-deps', line: 'waiting for registry' })
  emit({ type: 'log', stage: 'node-deps', line: 'downloading Chromium' })
  emit({ type: 'log', stage: 'node-deps', line: '  ' })
  emit({ type: 'log', line: 'checking status' })
  emit({ type: 'log', stage: 'previous-stage', line: 'finished' })
  emit({ type: 'manifest', stages: [], protocolVersion: 1 })
  await vi.advanceTimersByTimeAsync(1)
  expect(rejected).toHaveBeenCalledOnce()
  await expect(wait).rejects.toThrow(/no progress for 30 minutes/)
  expect(vi.getTimerCount()).toBe(0)
})

it('bounds a stuck install, post-install startup and ordinary startup, and cleans up cancelled waits', async () => {
  vi.useFakeTimers()

  for (const scenario of ['install', 'post-install', 'normal', 'cancel'] as const) {
    let emit!: (event: DesktopBootstrapEvent) => void
    const controller = new AbortController()
    const off = vi.fn()

    const wait = waitForDesktopBackend(
      () => new Promise(() => {}),
      {
        onBootstrapEvent: listener => {
          emit = listener

          return off
        }
      },
      controller.signal
    )

    const rejected = expect(wait).rejects.toThrow(
      scenario === 'install' ? /installation/ : scenario === 'cancel' ? /cancelled/ : /Timed out/
    )

    if (scenario === 'install' || scenario === 'post-install')
      {emit({ type: 'manifest', stages: [], protocolVersion: 1 })}

    if (scenario === 'post-install') {
      emit({ type: 'complete', marker: {} })
      emit({ type: 'stage', name: 'node-deps', state: 'running' })
      emit({ type: 'log', stage: 'node-deps', line: 'late output' })
    }

    if (scenario === 'cancel') {controller.abort()}
    else
      {await vi.advanceTimersByTimeAsync(scenario === 'install' ? INSTALL_WAIT_TIMEOUT_MS : BACKEND_BOOT_WAIT_TIMEOUT_MS)}

    await rejected
    expect(off).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  }
})
