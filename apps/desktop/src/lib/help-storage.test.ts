import { beforeEach, expect, it } from 'vitest'

import { dropHelpForProfile, helpScope, helpStorageKey, migrateHelpForProfile } from './help-storage'
import { readKey, writeKey } from './storage'

beforeEach(() => localStorage.clear())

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
