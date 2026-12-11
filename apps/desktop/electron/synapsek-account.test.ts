import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  AccountError,
  accountJson,
  type AccountStorage,
  loadAccount,
  parseAccountConfig,
  parseAccountSnapshot,
  saveAccount,
  SynapsekAccount,
  synapsekBrowserLogin
} from './synapsek-account'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
const user = '11111111-1111-4111-8111-111111111111'
const client = '33333333-3333-4333-8333-333333333333'
const paymentSnapshot = () => ({
  version: 1, userId: user, email: 'qa@example.com',
  billing: { plan: 'base', sku: 'plus', status: 'active', accessSource: 'stripe', includedMonthlyCredits: 0, personalPricingRevision: 'personal_20261121' },
  usage: { period: '2026-11', remainingIncludedCredits: 2148, reservedIncludedCredits: 0, purchasedAvailableCredits: 0, monthTokens: 0, debtCredits: 0,
    modelSpend: { availableUsd: 5.728, basis: 'paid_period' } }
})
it('preserves authoritative money separately from legacy credit projection', () => {
  const parsed = parseAccountSnapshot(paymentSnapshot())
  expect(parsed.usage?.modelSpend).toEqual({ availableUsd: 5.728, basis: 'paid_period' })
  expect(parsed.billing.personalPricingRevision).toBe('personal_20261121')
  expect(parsed.usage?.remainingIncludedCredits).toBe(2148)
})
it.each([NaN, Infinity, -1, '5.728', null])('rejects invalid money balance %s', value => {
  const input = paymentSnapshot()
  Object.assign(input.usage.modelSpend, { availableUsd: value })
  expect(() => parseAccountSnapshot(input)).toThrow('invalid_account_response')
})
it('does not invent money from legacy credits when the money field is absent', () => {
  const input = paymentSnapshot()
  Reflect.deleteProperty(input.usage, 'modelSpend')
  expect(parseAccountSnapshot(input).usage?.modelSpend).toBeUndefined()
})
it('preserves purchase history when the separate wallet is exhausted', () => {
  const input = paymentSnapshot()
  Object.assign(input.usage, { hasPurchasedCredits: true, purchasedAvailableCredits: 0 })
  expect(parseAccountSnapshot(input).usage?.hasPurchasedCredits).toBe(true)
  Object.assign(input.usage, { hasPurchasedCredits: 'yes' })
  expect(() => parseAccountSnapshot(input)).toThrow('invalid_account_response')
})
const origin = 'https://synapsek.example'

it('opens billing and credit management only at the configured Synapsek origin without credentials', async () => {
  const open = vi.fn(async (_url: string) => {})
  const account = new SynapsekAccount(origin, {} as AccountStorage, open)
  await account.openBilling()
  await account.openBilling('credits')
  await account.openSignup()
  expect(open.mock.calls.map(call => call[0])).toEqual([
    `${origin}/billing`,
    `${origin}/billing?section=credits`,
    `${origin}/signup?next=%2Fpricing`
  ])
})

const config = {
  version: 1 as const,
  clientId: client,
  issuer: 'https://staging.supabase.co/auth/v1',
  authorizeUrl: 'https://staging.supabase.co/auth/v1/oauth/authorize',
  tokenUrl: 'https://staging.supabase.co/auth/v1/oauth/token',
  redirectUri: 'http://127.0.0.1:49183/synapsek/callback',
  appOrigin: origin
}

const saved = {
  appOrigin: origin,
  issuer: config.issuer,
  clientId: client,
  userId: user,
  refreshToken: 'private-refresh'
}

const snapshot = (id = user) => ({
  version: 1,
  userId: id,
  email: 'test@example.com',
  billing: { plan: 'pro', sku: 'max', status: 'active', accessSource: 'stripe', includedMonthlyCredits: 8000 }
})

function fileStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hebri-account-'))
  dirs.push(dir)
  const file = path.join(dir, 'account.json')
  const key = randomBytes(32)

  const storage: AccountStorage = {
    available: () => true,
    encrypt: text => {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key, iv)
      const value = Buffer.concat([cipher.update(text), cipher.final()])

      return Buffer.concat([iv, cipher.getAuthTag(), value])
    },
    decrypt: value => {
      const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12))
      decipher.setAuthTag(value.subarray(12, 28))

      return Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString()
    },
    read: () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null),
    write: text => fs.writeFileSync(file, text, { mode: 0o600 }),
    clear: () => fs.rmSync(file, { force: true })
  }

  return { storage, file }
}

describe('Synapsek native account', () => {
  it('never treats an unverified rotated token as a warm authenticated identity', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    let mismatched = false
    const json = vi.fn(async (url: string) => {
      if (url.endsWith('action=config')) return config
      if (url === config.tokenUrl) return { token_type: 'Bearer', access_token: 'fixture-access', refresh_token: 'fixture-rotated', expires_in: 3600 }
      return { ...snapshot(mismatched ? client : user), managedInferenceEnabled: true }
    })
    const account = new SynapsekAccount(origin, storage, async () => {}, json)
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ choices: [] }))
    try {
      await account.managedRequest('completion', {}, 'first', user)
      saveAccount({ ...loadAccount(storage)!, refreshToken: 'replacement-refresh' }, storage)
      mismatched = true
      await expect(account.managedRequest('completion', {}, 'second', user)).rejects.toThrow('account_mismatch')
      await expect(account.managedRequest('completion', {}, 'third', user)).rejects.toThrow('account_mismatch')
      expect(request).toHaveBeenCalledOnce()
    } finally { request.mockRestore() }
  })
  it('revalidates rotated credentials and rejects identity replacement before a warm request', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    let rotations = 0
    const json = vi.fn(async (url: string) => {
      if (url.endsWith('action=config')) return config
      if (url === config.tokenUrl) return { token_type: 'Bearer', access_token: `access-${++rotations}`, refresh_token: `refresh-${rotations}`, expires_in: 3600 }
      return { ...snapshot(), managedInferenceEnabled: true }
    })
    const account = new SynapsekAccount(origin, storage, async () => {}, json)
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ choices: [] }))
    try {
      await account.managedRequest('completion', {}, 'first', user)
      saveAccount({ ...loadAccount(storage)!, refreshToken: 'rotated-by-another-helper' }, storage)
      await account.managedRequest('completion', {}, 'second', user)
      expect(rotations).toBe(2)
      expect(new Headers(request.mock.calls[1][1]?.headers).get('Authorization')).toBe('Bearer access-2')
      saveAccount({ ...loadAccount(storage)!, clientId: user }, storage)
      await expect(account.managedRequest('completion', {}, 'third', user)).rejects.toThrow('reauthentication_required')
      expect(request).toHaveBeenCalledTimes(2)
    } finally { request.mockRestore() }
  })
  it('uses one completion request per warm turn, keeping owner checks and server consent authoritative', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    let enabled = true
    const json = vi.fn(async (url: string) => {
      if (url.endsWith('action=config')) return config
      if (url === config.tokenUrl) return { token_type: 'Bearer', access_token: 'test-access', refresh_token: 'rotated', expires_in: 3600 }
      return { ...snapshot(), managedInferenceEnabled: enabled }
    })
    const account = new SynapsekAccount(origin, storage, async () => {}, json)
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => enabled
      ? Response.json({ choices: [] })
      : Response.json({ code: 'inference_not_enabled' }, { status: 403 }))
    try {
      await expect(account.managedRequest('completion', {}, 'fixture', client)).rejects.toThrow('restart_after_account_switch')
      expect(request).not.toHaveBeenCalled()
      await account.managedRequest('completion', {}, 'fixture', user)
      expect(request).toHaveBeenCalledOnce()
      expect(json).toHaveBeenCalledTimes(3) // config, rotate, identity snapshot
      json.mockClear()
      await account.managedRequest('completion', {}, 'fixture-2', user)
      expect(json).not.toHaveBeenCalled()
      enabled = false
      await expect(account.managedRequest('completion', {}, 'fixture', user)).rejects.toThrow('inference_not_enabled')
      expect(request).toHaveBeenCalledTimes(3)
      expect(json).not.toHaveBeenCalled()
      storage.clear()
      await expect(account.managedRequest('completion', {}, 'fixture', user)).rejects.toThrow('inference_not_enabled')
      expect(request).toHaveBeenCalledTimes(3)
    } finally { request.mockRestore() }
  })
  it('can revoke the account while a managed generation is still waiting for its response', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    const account = new SynapsekAccount(origin, storage, async () => {}, async url => {
      if (url.endsWith('action=config')) return config
      if (url === config.tokenUrl) return { token_type: 'Bearer', access_token: 'test-access', refresh_token: 'rotated', expires_in: 3600 }
      if (url.endsWith('action=revoke')) return { revoked: true, refreshRevoked: true }
      return { ...snapshot(), managedInferenceEnabled: true }
    })
    let release!: (value: Response) => void, started!: () => void
    const accepted = new Promise<void>(r => { started = r })
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      started(); return new Promise<Response>(r => { release = r })
    })
    const pending = account.managedRequest('completion', { stream: false }, 'test-request', user)
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await accepted
      const result = await Promise.race([account.signOut(user), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('account lock held during generation')), 1000)
      })])
      expect(result).toMatchObject({ state: 'signed_out' })
      expect(loadAccount(storage)).toBeNull()
    } finally {
      clearTimeout(timer); release(Response.json({ choices: [] })); await pending; request.mockRestore()
    }
  })
  it('keeps explicit local recovery available after the configured portal changes', async () => {
    const { storage } = fileStore()
    saveAccount({ ...saved, appOrigin: 'https://previous.example' }, storage)
    const json = vi.fn<typeof accountJson>()
    const account = new SynapsekAccount(origin, storage, async () => {}, json)
    await expect(account.signOut(user)).rejects.toThrow('reauthentication_required')
    expect(json).not.toHaveBeenCalled()
    const recovery = account.recoveryView(new AccountError('reauthentication_required'))
    expect(recovery.recoveryUserId).toBe(user)
    expect(await account.forgetLocal(recovery.recoveryUserId)).toEqual({ state: 'signed_out' })
  })
  it('preserves a replacement credential written while remote revocation is in flight', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    const replacement = { ...saved, userId: '22222222-2222-4222-8222-222222222222', refreshToken: 'other-session' }
    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      async url => {
        if (url.includes('action=config')) {
          return config
        }
        if (url === config.tokenUrl) {
          return { token_type: 'Bearer', access_token: 'access', refresh_token: 'rotated', expires_in: 3600 }
        }
        if (url.includes('action=revoke')) {
          saveAccount(replacement, storage)
          return { revoked: true, refreshRevoked: true }
        }
        return snapshot()
      }
    )
    await expect(account.signOut(user)).rejects.toThrow('account_mismatch')
    expect(loadAccount(storage)).toEqual(replacement)
  })
  it('does not let stale recovery controls clear a different saved account', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    const account = new SynapsekAccount(origin, storage, async () => {})
    await expect(account.forgetLocal('22222222-2222-4222-8222-222222222222')).rejects.toThrow('account_mismatch')
    await expect(account.forgetLocal(null)).rejects.toThrow('account_mismatch')
    expect(loadAccount(storage)).toEqual(saved)
    expect(await account.forgetLocal(user)).toEqual({ state: 'signed_out' })
  })
  it.each(['retry', 'logout', 'restart'])(
    'retains rotation ownership after a failed credential write: %s',
    async action => {
      const { storage } = fileStore()
      saveAccount(saved, storage)
      const write = storage.write
      let rejectWrites = false
      storage.write = text => {
        if (rejectWrites) {
          throw new Error('disk unavailable')
        }
        write(text)
      }
      let current = saved.refreshToken
      let rotations = 0
      const revokes: string[] = []
      const json = async (url: string, init?: RequestInit) => {
        if (url.includes('action=config')) {
          return config
        }
        if (url === config.tokenUrl) {
          if (new URLSearchParams(String(init?.body)).get('refresh_token') !== current) {
            throw new AccountError('refresh_token_revoked')
          }
          current = 'rotated-secret'
          rotations++
          rejectWrites = true // The issuer rotated before durable storage failed.
          return { token_type: 'Bearer', access_token: 'fresh-access', refresh_token: current, expires_in: 3600 }
        }
        if (url.includes('action=revoke')) {
          revokes.push((init?.headers as Record<string, string>).Authorization)
          return { revoked: true, refreshRevoked: true }
        }
        return snapshot()
      }
      const account = new SynapsekAccount(origin, storage, async () => {}, json)
      await expect(account.status()).rejects.toThrow('credential_save_failed')
      expect(loadAccount(storage)?.rotationPending).toBe(true)
      expect(account.recoveryView(new AccountError('credential_save_failed')).recoveryUserId).toBe(user)
      if (action === 'logout') {
        expect(await account.signOut(user)).toEqual({ state: 'signed_out' })
        expect(revokes).toEqual(['Bearer fresh-access'])
      } else if (action === 'retry') {
        rejectWrites = false
        expect((await account.status()).state).toBe('signed_in')
        expect(loadAccount(storage)?.refreshToken).toBe(current)
        expect(rotations).toBe(1)
      } else {
        rejectWrites = false
        const restarted = new SynapsekAccount(origin, storage, async () => {}, json)
        await expect(restarted.signOut(user)).rejects.toThrow('credential_save_failed')
        expect(loadAccount(storage)).not.toBeNull()
        expect(revokes).toEqual([])
      }
    }
  )

  it('revokes the current saved session after rotation succeeds but the status reply fails', async () => {
    const { storage } = fileStore()
    const clock = vi.spyOn(Date, 'now')
    let now = Date.now()
    clock.mockImplementation(() => now)
    let statusFails = false
    let currentRefresh = 'initial-refresh'
    const refreshes: string[] = []
    const revocations: string[] = []

    const server = http.createServer(async (req, res) => {
      res.setHeader('Content-Type', 'application/json')

      if (req.url?.includes('action=config')) {
        res.end(JSON.stringify(config))
      } else if (req.url?.includes('/oauth/token')) {
        let body = ''

        for await (const chunk of req) {
          body += chunk
        }
        const token = new URLSearchParams(body).get('refresh_token') || ''
        refreshes.push(token)

        if (token !== currentRefresh) {
          res.statusCode = 400
          res.end(JSON.stringify({ error_code: 'refresh_token_not_found' }))
        } else {
          currentRefresh = `rotation-${refreshes.length}`
          res.end(
            JSON.stringify({
              token_type: 'Bearer',
              access_token: currentRefresh + '-access',
              refresh_token: currentRefresh,
              expires_in: 3600
            })
          )
        }
      } else if (req.url?.includes('action=revoke')) {
        revocations.push(req.headers.authorization || '')
        res.end(JSON.stringify({ revoked: true, refreshRevoked: true }))
      } else if (req.url?.includes('action=bind')) {
        res.end(JSON.stringify({ expiresAt: new Date(now + 60000).toISOString() }))
      } else {
        res.statusCode = statusFails ? 503 : 200
        res.end(JSON.stringify(statusFails ? { code: 'unavailable' } : snapshot()))
      }
    })

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`

    const json: typeof accountJson = (url, init, max) =>
      accountJson(base + new URL(url).pathname + new URL(url).search, init, max)

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      json,
      async () => ({ accessToken: 'initial-access', refreshToken: currentRefresh, expiresAt: now + 120000 })
    )

    try {
      await account.signIn()
      now += 180000
      statusFails = true
      await expect(account.status()).rejects.toThrow('service_unavailable')
      expect(loadAccount(storage)?.refreshToken).toBe('rotation-1')
      now += 4000000
      expect(await account.signOut()).toEqual({ state: 'signed_out' })
      expect(refreshes).toEqual(['initial-refresh', 'rotation-1'])
      expect(revocations).toEqual(['Bearer rotation-2-access'])
      expect(loadAccount(storage)).toBeNull()
    } finally {
      clock.mockRestore()
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  })

  it('checks logout ownership locally before recovering an already revoked dashboard session', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)

    const json = vi.fn<typeof accountJson>(async url => {
      if (url.includes('action=config')) {
        return config
      }

      if (url === config.tokenUrl) {
        throw new AccountError('refresh_token_revoked')
      }
      throw new Error('Logout must not require an active account status')
    })

    const account = new SynapsekAccount(origin, storage, async () => {}, json)
    await expect(account.signOut('different-user')).rejects.toThrow('account_mismatch')
    expect(json).not.toHaveBeenCalled()
    expect(loadAccount(storage)).toEqual(saved)
    // Reloading the dashboard performs status first. A rejected refresh must
    // preserve enough durable state for a separate helper to finish logout.
    await expect(account.status()).rejects.toThrow('refresh_token_revoked')
    expect(loadAccount(storage)).toEqual(saved)
    const reloaded = new SynapsekAccount(origin, storage, async () => {}, json)
    expect(reloaded.recoveryView(new AccountError('refresh_token_revoked')).recoveryUserId).toBe(user)
    expect(await reloaded.signOut(user)).toEqual({ state: 'signed_out' })
    expect(loadAccount(storage)).toBeNull()
    expect(await account.signOut(user)).toEqual({ state: 'signed_out' })
  })

  it('recovers a lost logout reply only after the pinned issuer confirms the refresh token is gone', async () => {
    const { storage } = fileStore()
    let revoked = false
    let refreshStatus = 400
    let refreshBody: Record<string, unknown> = { error_code: 'refresh_token_not_found' }
    let refreshes = 0
    let revocations = 0

    const server = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json')

      if (req.url?.includes('action=config')) {
        res.end(JSON.stringify(config))
      } else if (req.url?.includes('/oauth/token')) {
        refreshes++
        res.statusCode = refreshStatus
        res.end(JSON.stringify(refreshBody))
      } else if (req.url?.includes('action=revoke')) {
        revocations++

        if (!revoked) {
          revoked = true
          req.socket.destroy() // The revoke committed, but its reply was lost.
        } else {
          res.statusCode = 401
          res.end(JSON.stringify({ code: 'unauthenticated' }))
        }
      } else if (req.url?.includes('action=bind')) {
        res.end(JSON.stringify({ expiresAt: new Date(Date.now() + 60000).toISOString() }))
      } else {
        res.end(JSON.stringify(snapshot()))
      }
    })

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`

    const json: typeof accountJson = (url, init, max) => {
      if (url.endsWith('/oauth/token')) {
        expect(url).toBe(config.tokenUrl)
      }

      return accountJson(base + new URL(url).pathname + new URL(url).search, init, max)
    }

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      json,
      async () => ({ accessToken: 'access', refreshToken: 'refresh', expiresAt: Date.now() + 3600000 })
    )

    try {
      await account.signIn()
      await expect(account.signOut()).rejects.toThrow()
      expect(loadAccount(storage)).not.toBeNull()
      // A server error with the same body is not evidence of revocation.
      refreshStatus = 500
      await expect(account.signOut()).rejects.toThrow('service_unavailable')
      expect(loadAccount(storage)).not.toBeNull()
      refreshStatus = 400
      refreshBody = { error_code: 'invalid_client' }
      await expect(account.signOut()).rejects.toThrow('service_unavailable')
      expect(loadAccount(storage)).not.toBeNull()
      refreshStatus = 200
      refreshBody = {
        token_type: 'Bearer',
        access_token: 'rotated-access',
        refresh_token: 'rotated-refresh',
        expires_in: 3600
      }
      const beforeRetry = revocations
      await expect(account.signOut()).rejects.toThrow('reauthentication_required')
      expect(revocations - beforeRetry).toBe(2)
      expect(loadAccount(storage)?.refreshToken).toBe('rotated-refresh')
      refreshStatus = 400
      refreshBody = { error_code: 'refresh_token_not_found' }
      expect(await account.signOut()).toEqual({ state: 'signed_out' })
      expect(loadAccount(storage)).toBeNull()
      expect(refreshes).toBe(4)
      // Restarting after the lost reply must also recover from the saved token.
      saveAccount(saved, storage)
      const restarted = new SynapsekAccount(origin, storage, async () => {}, json)
      expect(await restarted.signOut()).toEqual({ state: 'signed_out' })
      expect(loadAccount(storage)).toBeNull()
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  })

  it('does not treat a non-token endpoint or changed issuer as refresh revocation', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    let calls = 0

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      async () => {
        calls++

        return {
          ...config,
          issuer: 'https://other.supabase.co/auth/v1',
          authorizeUrl: 'https://other.supabase.co/auth/v1/oauth/authorize',
          tokenUrl: 'https://other.supabase.co/auth/v1/oauth/token'
        }
      }
    )

    await expect(account.signOut()).rejects.toThrow('reauthentication_required')
    expect(calls).toBe(1)
    expect(loadAccount(storage)).not.toBeNull()

    const server = http.createServer((_req, res) => {
      res.writeHead(400, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error_code: 'refresh_token_not_found' }))
    })

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))

    try {
      const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
      await expect(accountJson(`${base}/api/desktop-account?action=revoke`, { method: 'POST' })).rejects.toThrow(
        'service_unavailable'
      )
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  })

  it('sends team commands over authenticated HTTP and denies account switches before transmission', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    let calls = 0
    let connectorCalls = 0
    let consent = true

    const server = http.createServer(async (req, res) => {
      res.setHeader('Content-Type', 'application/json')

      if (req.url?.includes('action=config')) {
        res.end(JSON.stringify(config))

        return
      }

      if (req.url?.includes('/oauth/token')) {
        res.end(
          JSON.stringify({
            token_type: 'bearer',
            access_token: 'test-access',
            refresh_token: 'rotated',
            expires_in: 3600
          })
        )

        return
      }

      expect(req.headers.authorization).toBe('Bearer test-access')

      if (req.url === '/api/hebri-connectors') {
        connectorCalls++
        const chunks: Buffer[] = []

        for await (const chunk of req) {
          chunks.push(chunk)
        }
        expect(JSON.parse(Buffer.concat(chunks).toString())).toEqual({ command: { action: 'catalog' } })
        res.end(JSON.stringify({ items: [] }))

        return
      }

      if (req.url === '/api/teams') {
        calls++
        const chunks: Buffer[] = []

        for await (const chunk of req) {
          chunks.push(chunk)
        }

        const command = JSON.parse(Buffer.concat(chunks).toString())
        expect(command.expectedUserId).toBe(user)
        expect(command).not.toHaveProperty('accessToken')

        if (!consent) {
          res.statusCode = 403
          res.end(JSON.stringify({ code: 'team_consent_required' }))

          return
        }

        res.end(JSON.stringify({ userId: user, teams: [{ id: client, name: 'Private team', role: 'member' }] }))

        return
      }

      res.end(JSON.stringify(snapshot()))
    })

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      (url, init, max) => accountJson(base + new URL(url).pathname + new URL(url).search, init, max)
    )

    try {
      const command = { action: 'list', data: {}, expectedUserId: user }
      expect(await account.connectorRequest({ command: { action: 'catalog' } }, user)).toEqual({ items: [] })
      await expect(account.connectorRequest({ command: { action: 'catalog' } }, client)).rejects.toThrow(
        'account_mismatch'
      )
      await expect(account.connectorRequest({ value: 'x'.repeat(24_001) }, user)).rejects.toThrow()
      expect(connectorCalls).toBe(1)
      expect((await account.teamRequest(command)).teams[0].name).toBe('Private team')
      await expect(account.teamRequest({ ...command, expectedUserId: client })).rejects.toThrow('account_mismatch')
      expect(calls).toBe(1)
      consent = false
      await expect(account.teamRequest(command)).rejects.toThrow('team_consent_required')
      await account.forgetLocal()
      await expect(account.teamRequest(command)).rejects.toThrow('account_mismatch')
      expect(calls).toBe(2)
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  })
  it('waits for the exact browser binding before persisting and revokes rejected sessions over real HTTP', async () => {
    for (const approve of [true, false]) {
      const { storage } = fileStore()

      let base = '',
        issuedChallenge = '',
        opened = false,
        reads = 0,
        revoked = false

      const server = http.createServer(async (req, res) => {
        const url = new URL(req.url!, base)
        res.setHeader('Content-Type', 'application/json')

        if (url.searchParams.get('action') === 'config') {
          res.end(JSON.stringify({ ...config, appOrigin: base }))

          return
        }

        expect(req.headers.authorization).toBe('Bearer native-test-token')

        if (url.searchParams.get('action') === 'bind') {
          const chunks = []

          for await (const chunk of req) {
            chunks.push(chunk)
          }

          issuedChallenge = JSON.parse(Buffer.concat(chunks).toString()).challenge
          expect(issuedChallenge).toMatch(/^[a-f0-9]{64}$/)
          res.end(JSON.stringify({ expiresAt: new Date(Date.now() + 60000).toISOString() }))
        } else if (url.searchParams.get('action') === 'revoke') {
          revoked = true
          res.end(JSON.stringify({ revoked: true, refreshRevoked: true }))
        } else {
          expect(opened).toBe(true)
          expect(loadAccount(storage)).toBeNull()
          reads++

          if (approve && reads > 1) {
            res.end(JSON.stringify(snapshot()))
          } else {
            res.statusCode = approve ? 403 : 401
            res.end(JSON.stringify({ code: approve ? 'session_binding_required' : 'session_revoked' }))
          }
        }
      })

      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
      base = `http://127.0.0.1:${(server.address() as { port: number }).port}`

      try {
        const account = new SynapsekAccount(
          base,
          storage,
          async url => {
            expect(url).toBe(`${base}/desktop/authorize#binding=${issuedChallenge}`)
            expect(url).not.toContain('native-test-token')
            opened = true
          },
          accountJson,
          async () => ({
            accessToken: 'native-test-token',
            refreshToken: 'private-refresh',
            expiresAt: Date.now() + 3600000
          })
        )

        if (approve) {
          expect((await account.signIn()).state).toBe('signed_in')
          expect(reads).toBe(2)
          expect(loadAccount(storage)?.userId).toBe(user)
        } else {
          await expect(account.signIn()).rejects.toThrow('reauthentication_required')
          expect(loadAccount(storage)).toBeNull()
          expect(revoked).toBe(true)
        }
      } finally {
        server.closeAllConnections()
        await new Promise<void>(resolve => server.close(() => resolve()))
      }
    }
  })
  it('persists only protected refresh material and restores it after restart', () => {
    const { storage, file } = fileStore()
    saveAccount(saved, storage)
    expect(fs.readFileSync(file, 'utf8')).not.toContain(saved.refreshToken)
    expect(loadAccount(storage)).toEqual(saved)
  })
  it('rejects plaintext legacy blobs and unavailable encryption', () => {
    const { storage } = fileStore()
    storage.write(JSON.stringify({ encoding: 'plain', value: JSON.stringify(saved) }))
    expect(() => loadAccount(storage)).toThrow('stored_session_unavailable')
    storage.available = () => false
    expect(() => saveAccount(saved, storage)).toThrow('secure_storage_unavailable')
  })
  it('surfaces disk failures without claiming persistence', () => {
    const { storage } = fileStore()

    storage.write = () => {
      throw new Error('disk unavailable')
    }

    expect(() => saveAccount(saved, storage)).toThrow('disk unavailable')
  })
  it('does not accept changed issuer, callback or portal origins', () => {
    expect(parseAccountConfig(config, origin)).toEqual(config)
    expect(() => parseAccountConfig({ ...config, tokenUrl: 'https://evil.example' }, origin)).toThrow()
    expect(() =>
      parseAccountConfig({ ...config, redirectUri: 'http://0.0.0.0:49183/synapsek/callback' }, origin)
    ).toThrow()
    expect(() => parseAccountConfig(config, 'https://other.example')).toThrow()
  })
  it('serialises refresh, binds identity and never returns credentials to the UI', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    let refreshes = 0

    const api = async (url: string) => {
      if (url.endsWith('action=config')) {
        return config
      }

      if (url === config.tokenUrl) {
        refreshes++

        return { token_type: 'Bearer', access_token: 'access', refresh_token: 'rotated', expires_in: 3600 }
      }

      return snapshot()
    }

    const account = new SynapsekAccount(origin, storage, async () => {}, api)
    const views = await Promise.all([account.status(), account.status()])
    expect(refreshes).toBe(1)
    expect(JSON.stringify(views)).not.toContain('rotated')
    expect(loadAccount(storage)?.refreshToken).toBe('rotated')

    const other = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      async url =>
        url.endsWith('action=config')
          ? config
          : url === config.tokenUrl
            ? { token_type: 'Bearer', access_token: 'other', refresh_token: 'other-refresh', expires_in: 3600 }
            : snapshot('22222222-2222-4222-8222-222222222222')
    )

    await expect(other.status()).rejects.toThrow('account_mismatch')
  })
  it('persists logout, refuses silent account replacement, and supports A to B to A', async () => {
    const { storage } = fileStore()
    let id = user

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      async url =>
        url.endsWith('action=config')
          ? config
          : url.endsWith('action=bind')
            ? { expiresAt: new Date(Date.now() + 60000).toISOString() }
            : url.endsWith('action=revoke')
              ? { revoked: true, refreshRevoked: true }
              : snapshot(id),
      async () => ({ accessToken: 'access', refreshToken: 'refresh', expiresAt: Date.now() + 3600000 })
    )

    await account.signIn()
    await expect(account.signIn()).rejects.toThrow('sign_out_before_switching')
    await account.signOut()
    expect(loadAccount(storage)).toBeNull()
    id = '22222222-2222-4222-8222-222222222222'
    expect((await account.signIn()).account?.userId).toBe(id)
    await account.signOut()
    id = user
    expect((await account.signIn()).account?.userId).toBe(user)
  })
  it('runs a real loopback callback and redeems only the correct state with PKCE', async () => {
    const probe = http.createServer()
    await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve))
    const port = (probe.address() as { port: number }).port
    await new Promise<void>(resolve => probe.close(() => resolve()))
    const c = { ...config, redirectUri: `http://127.0.0.1:${port}/synapsek/callback` }
    let challenge = ''
    let exchanges = 0

    const tokens = await synapsekBrowserLogin(
      c,
      async url => {
        const authorize = new URL(url)
        challenge = authorize.searchParams.get('code_challenge')!
        const bad = await fetch(`${c.redirectUri}?code=wrong&state=wrong`)
        expect(bad.status).toBe(400)
        await fetch(`${c.redirectUri}?code=single-use&state=${authorize.searchParams.get('state')}`)
      },
      async (_url, init) => {
        exchanges++
        const form = new URLSearchParams(init?.body as string)
        expect(form.get('redirect_uri')).toBe(c.redirectUri)
        expect(createHash('sha256').update(form.get('code_verifier')!).digest('base64url')).toBe(challenge)

        return { token_type: 'Bearer', access_token: 'access', refresh_token: 'refresh', expires_in: 3600 }
      },
      3000
    )

    expect(exchanges).toBe(1)
    expect(tokens.accessToken).toBe('access')
    await expect(fetch(c.redirectUri)).rejects.toThrow()
  })
  it('does not send existing credentials after the portal origin changes', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)
    let calls = 0

    const account = new SynapsekAccount(
      'https://other.example',
      storage,
      async () => {},
      async () => {
        calls++

        return config
      }
    )

    await expect(account.status()).rejects.toThrow('reauthentication_required')
    await expect(account.signOut()).rejects.toThrow('reauthentication_required')
    expect(calls).toBe(0)
  })
  it('retries partial revocation without requiring the now-revoked account endpoint', async () => {
    const { storage } = fileStore()
    let revocations = 0

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      async url => {
        if (url.endsWith('action=config')) {
          return config
        }

        if (url.endsWith('action=bind')) {
          return { expiresAt: new Date(Date.now() + 60000).toISOString() }
        }

        if (url.endsWith('action=revoke')) {
          return { revoked: true, refreshRevoked: ++revocations > 1 }
        }

        return snapshot()
      },
      async () => ({ accessToken: 'access', refreshToken: 'refresh', expiresAt: Date.now() + 3600000 })
    )

    await account.signIn()
    await expect(account.signOut()).rejects.toThrow('revocation_incomplete')
    expect(loadAccount(storage)).not.toBeNull()
    expect(await account.signOut()).toEqual({ state: 'signed_out' })
    expect(loadAccount(storage)).toBeNull()
  })
  it('attempts server revocation when encrypted persistence fails after sign-in', async () => {
    const { storage } = fileStore()

    storage.write = () => {
      throw new Error('disk unavailable')
    }

    const calls: string[] = []

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      async url => {
        calls.push(url)

        return url.endsWith('action=config')
          ? config
          : url.endsWith('action=bind')
            ? { expiresAt: new Date(Date.now() + 60000).toISOString() }
            : url.endsWith('action=revoke')
              ? { revoked: true, refreshRevoked: true }
              : snapshot()
      },
      async () => ({ accessToken: 'access', refreshToken: 'refresh', expiresAt: Date.now() + 3600000 })
    )

    await expect(account.signIn()).rejects.toThrow('disk unavailable')
    expect(calls.at(-1)).toBe(`${origin}/api/desktop-account?action=revoke`)
    expect(loadAccount(storage)).toBeNull()
  })
  it('keeps local removal distinct from successful server revocation', async () => {
    const { storage } = fileStore()
    saveAccount(saved, storage)

    const account = new SynapsekAccount(
      origin,
      storage,
      async () => {},
      async () => {
        throw new Error('offline')
      }
    )

    await expect(account.signOut()).rejects.toThrow('offline')
    expect(loadAccount(storage)).not.toBeNull()
    expect(await account.forgetLocal()).toEqual({ state: 'signed_out' })
    expect(loadAccount(storage)).toBeNull()
  })
})
