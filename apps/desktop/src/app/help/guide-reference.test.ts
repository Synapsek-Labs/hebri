import { describe, expect, it } from 'vitest'

import { guideReference, localGuideAnswer } from './guide-reference'

describe('Guide Me offline reference', () => {
  const skill = guideReference('/capabilities', '?tab=skills')
  const tools = guideReference('/capabilities', '?tab=toolsets')
  const artifacts = guideReference('/artifacts', '')

  it('explains the current section and remembers the named control across a follow-up', () => {
    expect(localGuideAnswer(skill, 'What can I do here?')).toMatchObject({ covered: true, topic: 'skills' })
    expect(localGuideAnswer(artifacts, 'What can I do here?').text).toMatch(/indexed outputs/)
    const named = localGuideAnswer(skill, 'What is Guided Mode?')
    expect(localGuideAnswer(skill, 'What happens if I enable it?', named.topic).text).toMatch(/local guided tours/)
    expect(localGuideAnswer(skill, 'What happens if I enable it?', 'skills').text).toMatch(/installed skill.*new chats/)
    expect(localGuideAnswer(tools, 'What happens if I enable it?').text).toMatch(/toolset.*new chats/i)
    expect(localGuideAnswer(artifacts, 'What does this switch do?').text).toMatch(/which control/i)
    expect(localGuideAnswer(artifacts, 'What is a skill?').topic).toBe('skills')
  })

  it('recognizes unavailable live state and honestly signals unsupported questions', () => {
    expect(localGuideAnswer(tools, 'Is this configured?')).toMatchObject({
      text: expect.stringMatching(/cannot see your live configuration/),
      covered: true
    })

    for (const question of [
      'Can Hebri calibrate thermal spectrometers?',
      'Can a skill calculate my usage balance?',
      'Does Guided Mode install other tools?'
    ]) {
      expect(localGuideAnswer(skill, question).covered).toBe(false)
    }
  })

  it('includes only authored facts for a matching step and drops stale or unrecognized steps', () => {
    const position = { tutorialId: 'capability-skills', stepIndex: 1 }
    const active = guideReference('/capabilities', '?tab=skills&profile=private-value', position)
    expect(active.label).toContain('Review before enabling')
    expect(localGuideAnswer(active, 'Explain this step').text).toContain('new chats')
    expect(JSON.stringify(active)).not.toMatch(/private-value|data-tour|capability-page/)
    expect(guideReference('/capabilities', '?tab=toolsets', position)).toEqual(tools)
    expect(guideReference('/capabilities', '?tab=skills', { ...position, stepIndex: -1 })).toEqual(skill)
  })

  it('identifies only allowlisted tabs, modes and session types', () => {
    expect(guideReference('/private-session-name', '?token=secret').label).toBe('Chat')
    expect(guideReference('/private/foreign/plugin', '?token=secret').id).toBe('unknown')
    expect(guideReference('/settings', '', undefined, 'simple').id).toBe('billing')
    expect(guideReference('/settings', '', undefined, 'advanced').label).toMatch(/Model.*Main model/)
    expect(guideReference('/settings', '?tab=config:safety&page=privacy', undefined, 'simple').id).toBe('billing')
    expect(guideReference('/settings', '?tab=providers&pview=sensitive', undefined, 'advanced').label).toMatch(
      /Providers.*Accounts/
    )
    expect(guideReference('/artifacts', '?tab=image').label).toContain('Images')
    expect(guideReference('/artifacts', '?tab=private')).toEqual(artifacts)
  })
})
