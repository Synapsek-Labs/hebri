import { afterEach, expect, it, vi } from 'vitest'

import { askGuideModel } from './guide-model'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/store/gateway', () => ({ requestGatewayForAgent: request }))
vi.mock('@/store/connections', () => ({ $activeConnectionId: { get: () => 'device-a' } }))
vi.mock('@/store/profile', () => ({ $activeGatewayProfile: { get: () => 'bit-a' } }))

afterEach(() => request.mockReset())
const context = { id: 'skills', label: 'Skills', reference: 'Skill changes take effect in new chats.' }

it('sends a bounded help question and one prior exchange to the selected Bit without tooling or session access', async () => {
  request.mockResolvedValue({ text: '  A text reply  ' })
  const signal = new AbortController().signal

  const result = await askGuideModel(
    context,
    'Follow up?',
    { question: 'x'.repeat(500), answer: 'y'.repeat(1000) },
    signal
  )

  expect(result).toBe('A text reply')
  expect(request).toHaveBeenCalledTimes(1)
  const [connection, profile, method, params, timeout, requestSignal] = request.mock.calls[0]
  expect([connection, profile, method, timeout, requestSignal]).toEqual([
    'device-a',
    'bit-a',
    'llm.oneshot',
    75_000,
    signal
  ])
  expect(Object.keys(params).sort()).toEqual(['input', 'instructions', 'max_tokens', 'task', 'temperature'])
  expect(params.instructions).toContain(context.reference)
  expect(params.instructions).not.toContain('Follow up?')
  expect(JSON.parse(params.input)).toEqual({
    question: 'Follow up?',
    previous: { question: 'x'.repeat(450), answer: 'y'.repeat(900) }
  })
})

it('rejects empty, oversized, and cancelled questions locally, and treats a blank reply as a failure', async () => {
  await expect(askGuideModel(context, ' ')).rejects.toThrow()
  await expect(askGuideModel(context, 'x'.repeat(1201))).rejects.toThrow()
  await expect(askGuideModel(context, 'Question', undefined, AbortSignal.abort())).rejects.toThrow()
  expect(request).not.toHaveBeenCalled()
  request.mockResolvedValue({ text: '  ' })
  await expect(askGuideModel(context, 'Question')).rejects.toThrow('empty')
})
