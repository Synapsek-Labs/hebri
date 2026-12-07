import type { DesktopBootstrapEvent, DesktopBootstrapStageState, DesktopBootstrapState } from '@/global'

import { BACKEND_BOOT_WAIT_TIMEOUT_MS, TimeoutError } from './with-timeout'

interface BootstrapSource {
  getBootstrapState?: () => Promise<DesktopBootstrapState>
  onBootstrapEvent?: (listener: (event: DesktopBootstrapEvent) => void) => () => void
}

// A slow download can outlast a backend health check. Bound installation
// inactivity and give the backend its own startup budget after setup completes.
export const INSTALL_WAIT_TIMEOUT_MS = 30 * 60_000

export function waitForDesktopBackend<T>(
  connect: () => Promise<T>,
  desktop: BootstrapSource,
  signal: AbortSignal
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let mode: 'backend' | 'choice' | 'install' | undefined
    const stages = new Map<string, DesktopBootstrapStageState>()
    const recentStageLines: string[] = []
    let settled = false
    let eventSeen = false
    let unsubscribe: (() => void) | undefined

    const finish = (error?: unknown, value?: T) => {
      if (settled) {return}
      settled = true
      clearTimeout(timer)
      unsubscribe?.()
      signal.removeEventListener('abort', abort)

      if (error) {reject(error)}
      else {resolve(value as T)}
    }

    const abort = () => finish(new Error('Desktop connection cancelled'))

    const resetTimer = () => {
      clearTimeout(timer)

      if (mode === 'choice') {return}
      const installing = mode === 'install'
      timer = setTimeout(
        () =>
          finish(
            new TimeoutError(
              installing
                ? 'Hebri installation showed no progress for 30 minutes. Check the installer output and retry.'
                : 'Timed out connecting to Hebri backend'
            )
          ),
        installing ? INSTALL_WAIT_TIMEOUT_MS : BACKEND_BOOT_WAIT_TIMEOUT_MS
      )
    }

    const transition = (next: typeof mode) => {
      if (settled || mode === next) {return}
      mode = next
      stages.clear()
      recentStageLines.length = 0
      resetTimer()
    }

    signal.addEventListener('abort', abort, { once: true })

    if (signal.aborted) {
      abort()

      return
    }

    transition('backend')
    unsubscribe = desktop.onBootstrapEvent?.(event => {
      if (settled) {return}
      // Only lifecycle events supersede the snapshot. A renderer reloading
      // during setup may receive stage output before it learns setup is active.
      if (event.type === 'stage' && mode === 'install') {
        const previous = stages.get(event.name)
        if (event.state === 'pending' || event.state === previous) {return}
        if (previous && previous !== 'pending' && previous !== 'running') {return}
        stages.set(event.name, event.state)
        recentStageLines.length = 0
        resetTimer()
        return
      }
      if (event.type === 'log' && mode === 'install' && event.stage && stages.get(event.stage) === 'running') {
        const line = event.line.trim()
        // A stalled process may repeat several status lines. Remember a small
        // window without collecting the installer's entire output here.
        if (line && !recentStageLines.includes(line)) {
          recentStageLines.push(line)
          if (recentStageLines.length > 16) {recentStageLines.shift()}
          resetTimer()
        }
        return
      }
      if (!['setup-choice', 'manifest', 'complete', 'dismissed', 'failed'].includes(event.type)) {return}
      eventSeen = true

      if (event.type === 'setup-choice') {transition(event.active ? 'choice' : 'backend')}
      else if (event.type === 'manifest') {transition('install')}
      else if (event.type === 'complete' || event.type === 'dismissed') {transition('backend')}
      else if (event.type === 'failed') {finish(new Error(event.error))}
    })
    void desktop
      .getBootstrapState?.()
      .then(state => {
        // A delayed snapshot must not overwrite a newer completion/failure event.
        if (eventSeen || settled) {return}

        if (state.error) {finish(new Error(state.error))}
        else {
          transition(state.setupChoice ? 'choice' : state.active ? 'install' : 'backend')
          if (mode === 'install') {
            for (const [name, stage] of Object.entries(state.stages ?? {})) {stages.set(name, stage.state)}
          }
        }
      })
      .catch(() => undefined)
    Promise.resolve()
      .then(connect)
      .then(
        value => finish(undefined, value),
        error => finish(error)
      )
  })
}
