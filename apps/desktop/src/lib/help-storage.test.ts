import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { dropHelpForProfile, helpScope, helpStorageKey, migrateHelpForProfile } from './help-storage'
import { readKey, writeKey } from './storage'

describe.each(['browser', 'Storage API adapter'] as const)('%s', implementation => {
  beforeEach(() => {
    if (implementation === 'Storage API adapter') {
      // Like the Node 26 CI setup: values are exposed through the Storage API,
      // not as enumerable object properties. Both implementations must work.
      const values = new Map<string, string>()

      const storage: Storage = {
        get length() {
          return values.size
        },
        key: index => [...values.keys()][index] ?? null,
        getItem: key => values.get(String(key)) ?? null,
        setItem: (key, value) => {
          values.set(String(key), String(value))
        },
        removeItem: key => {
          values.delete(String(key))
        },
        clear: () => values.clear()
      }

      vi.stubGlobal('localStorage', storage)
      expect(window.localStorage).toBe(storage)
    }

    localStorage.clear()
  })

  afterEach(() => vi.unstubAllGlobals())

  it('moves local preferences and progress on rename without changing a remote Bit', () => {
    const key = (connection: string, profile: string, field: string) =>
      helpStorageKey(helpScope(connection, profile), field)

    for (const field of ['guided', 'tutorial:first-chat']) {
      writeKey(key('local', 'old', field), '1')
      writeKey(key('remote', 'old', field), '2')
    }

    migrateHelpForProfile('old', 'new')

    for (const field of ['guided', 'tutorial:first-chat']) {
      expect(readKey(key('local', 'old', field))).toBeNull()
      expect(readKey(key('local', 'new', field))).toBe('1')
      expect(readKey(key('remote', 'old', field))).toBe('2')
    }

    dropHelpForProfile('new')
    expect(readKey(key('local', 'new', 'guided'))).toBeNull()
    expect(readKey(key('remote', 'old', 'guided'))).toBe('2')
    dropHelpForProfile('old', { connectionId: 'remote', profile: 'old' })
    expect(readKey(key('remote', 'old', 'guided'))).toBeNull()
  })

  it('does not overwrite an existing destination preference', () => {
    writeKey(helpStorageKey(helpScope('local', 'old'), 'guided'), 'true')
    writeKey(helpStorageKey(helpScope('local', 'new'), 'guided'), 'false')
    migrateHelpForProfile('old', 'new')
    expect(readKey(helpStorageKey(helpScope('local', 'new'), 'guided'))).toBe('false')
  })
})
