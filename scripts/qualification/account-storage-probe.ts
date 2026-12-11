import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { saveAccount, loadAccount, type AccountStorage } from '../../apps/desktop/electron/synapsek-account'
import { writeSecretFileAtomic } from '../../apps/desktop/electron/hardening'

// Runs inside the unmodified signed Electron process. Only synthetic credentials
// are used; safeStorage is the real OS implementation, never a mock keychain.
export function probe(safeStorage: any, root: string, phase: string) {
  assert.ok(safeStorage.isEncryptionAvailable(), 'Native encryption is unavailable')
  const expected = (name: string, rotated = false) => ({
    appOrigin: 'https://qualification.invalid',
    issuer: 'https://qualification.invalid/auth/v1',
    clientId: 'synthetic-client', userId: `synthetic-user-${name}`,
    refreshToken: `not-a-real-credential-${name}-${rotated ? 'rotated' : 'initial'}`
  })
  const store = (name: string): AccountStorage => {
    const file = path.join(root, `${name}.enc.json`)
    return {
      available: () => safeStorage.isEncryptionAvailable(),
      encrypt: value => safeStorage.encryptString(value),
      decrypt: value => safeStorage.decryptString(value),
      read: () => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null,
      write: value => writeSecretFileAtomic(file, value, { encoding: 'utf8' }),
      clear: () => fs.rmSync(file, { force: true })
    }
  }
  for (const name of ['a', 'b']) {
    const storage = store(name)
    if (phase === 'write') {
      assert.equal(loadAccount(storage), null)
      saveAccount(expected(name), storage)
    }
    const rotated = phase === 'verify-rotation' && name === 'a'
    assert.deepEqual(loadAccount(storage), expected(name, rotated))
    const raw = storage.read()!
    assert.equal(JSON.parse(raw).encoding, 'os-protected')
    assert.ok(!raw.includes(expected(name, rotated).refreshToken), 'Plaintext credential persisted')
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(path.join(root, `${name}.enc.json`)).mode & 0o777, 0o600)
    }
  }
  if (phase === 'read-and-rotate') {
    saveAccount(expected('a', true), store('a'))
    assert.deepEqual(loadAccount(store('a')), expected('a', true))
    assert.deepEqual(loadAccount(store('b')), expected('b'))
  }
  if (phase === 'verify-rotation') {
    const storage = store('a')
    const before = storage.read()
    assert.throws(() => saveAccount(expected('a'), { ...storage, available: () => false }), /secure_storage_unavailable/)
    assert.equal(storage.read(), before, 'Failed save changed the persisted account')
    assert.deepEqual(loadAccount(storage), expected('a', true))
  }
  return { phase, nativeEncryption: true, accountRoundtrip: true, accountRecordsIsolated: true }
}
