import { routeSessionId } from '@/app/routes'
import { SECTIONS } from '@/app/settings/constants'
import { simpleSettingsAllowed } from '@/app/settings/simple-settings-policy'
import { resolveSettingsSubpage, settingsSubpages } from '@/app/settings/subpages'
import type { SettingsView } from '@/app/settings/types'
import { en } from '@/i18n/en'
import { searchFold } from '@/lib/text'
import { $interfaceMode, type InterfaceMode } from '@/store/interface-mode'

import { tutorials } from './tutorial-library'

export interface GuideReference {
  id: string
  label: string
  reference: string
}

export interface LocalGuideAnswer {
  text: string
  topic?: string
  covered: boolean
}

const reference = (id: string, label: string, text: string): GuideReference => ({ id, label, reference: text })

const chat = reference(
  'chat',
  'Chat',
  'Write a message to the selected Bit. You can edit your draft before choosing Send. Sending a normal chat uses its configured model and can incur charges.'
)

const skills = reference(
  'skills',
  'Skills',
  'Find installed skills and browse the skill catalogue. Select a skill to inspect its instructions and prerequisites. The individual skill switch controls whether its instructions are available to the selected Bit in new chats.'
)

const tools = reference(
  'toolsets',
  'Toolsets',
  'Select a toolset to inspect its tools and configuration. The switch enables or disables that group for the selected Bit in new chats. Tools can require additional setup or approval.'
)

const connectors = reference(
  'connectors',
  'Connectors',
  'Choose a service to review how it connects and which permissions it requests. A listing alone does not grant access. Managed connections require the service to be available and the Bit to have consent. A direct MCP server uses its own setup.'
)

const plugins = reference(
  'plugins',
  'Plugins',
  'Open a plugin to review its source, publisher, prerequisites and permissions. Check whether it is a desktop plugin or an agent package before using the relevant manager.'
)

const artifacts = reference(
  'artifacts',
  'Artifacts',
  'Explore indexed outputs such as files, images and links. Use the type tabs to filter the list. Select an item to inspect it. Access to a file on another device can depend on that device being available.'
)

const jobs = reference(
  'cron',
  'Scheduled jobs',
  'Create or inspect scheduled work for a Bit. Select a job to review its instructions and timing. Pause and Resume control future scheduled runs. Run now is a separate action.'
)

const billing = reference(
  'billing',
  'Billing',
  'Use the Synapsek account panel to sign in, complete device approval and review available usage. Signing in alone does not switch your model. Use Synapsek for new chats is a separate choice. The panel distinguishes monthly token usage from purchased credits.'
)

const unknown = reference('unknown', 'Current screen', 'There is no built-in reference for this screen.')

const routes = new Map([
  ['/', chat],
  ['/cron', jobs],
  [
    '/profiles',
    reference(
      'profiles',
      'Bits',
      'Select a Bit to inspect its profile. When creating one, review its model and instructions before saving.'
    )
  ],
  [
    '/agents',
    reference(
      'agents',
      'Agent activity',
      'Inspect delegated work and the progress of agents. Available activity depends on the selected workspace.'
    )
  ],
  [
    '/messaging',
    reference(
      'messaging',
      'Messaging',
      'Select a supported messaging service and review its setup and account requirements before connecting.'
    )
  ],
  [
    '/webhooks',
    reference(
      'webhooks',
      'Webhooks',
      'Review the events that trigger a webhook and its destination. Check the available integration and access before changing a subscription.'
    )
  ],
  [
    '/session-import',
    reference('session-import', 'Session import', 'Review supported sources and select the conversation to import.')
  ],
  [
    '/starmap',
    reference(
      'starmap',
      'Star map',
      'Explore the selected profile’s learning history. What appears depends on the records available for that Bit.'
    )
  ]
])

const capabilityTabs = new Map([skills, tools, connectors, plugins].map(item => [item.id, item]))

const artifactFilters = new Map([
  ['image', 'Images'],
  ['file', 'Files'],
  ['link', 'Links']
])

const commandSections = new Map([
  ['sessions', 'Inspect and search recorded sessions.'],
  ['system', 'Review gateway and system status.'],
  ['usage', 'Review recorded usage for the selected period.'],
  ['maintenance', 'Review maintenance controls and read each confirmation before acting.']
])

const nav = en.settings.nav

const settingsViews = new Map<SettingsView, string>([
  ['providers', nav.providers],
  ['gateway', nav.gateway],
  ['connections', nav.gateway],
  ['computer-control', nav.computerControl],
  ['keybinds', nav.keybinds],
  ['keys', nav.apiKeys],
  ['vault', nav.vault],
  ['notifications', nav.notifications],
  ['billing', nav.billing],
  ['messaging', 'Messaging'],
  ['sessions', nav.sessions],
  ['about', nav.about],
  ...SECTIONS.map(({ id, label }): [SettingsView, string] => [`config:${id}`, label])
])

const providerTabs = new Map([
  ['accounts', nav.providerAccounts],
  ['keys', nav.providerApiKeys],
  ['local', nav.providerLocalModels],
  ['custom-endpoints', nav.providerCustomEndpoints]
])

function settingsReference(params: URLSearchParams, mode: InterfaceMode): GuideReference {
  const requested = params.get('tab') as SettingsView
  const view = settingsViews.has(requested) ? requested : mode === 'simple' ? 'billing' : 'config:model'
  const page = resolveSettingsSubpage(view, params)

  if (view === 'billing' || (mode === 'simple' && !simpleSettingsAllowed(view, page))) {
    return billing
  }

  const subpage = settingsSubpages(view).find(item => item.id === page)
  let child = subpage && en.settings.subpages[subpage.labelKey]

  if (view === 'providers') {
    child = providerTabs.get(params.get('pview') ?? '') ?? nav.providerAccounts
  }

  if (view === 'keys') {
    child = params.get('kview') === 'settings' ? nav.keysSettings : nav.keysTools
  }

  const label = [settingsViews.get(view), child].filter(Boolean).join(' / ')

  return reference(
    'settings:' + view + ':' + (child ?? ''),
    label,
    'In Settings, ' +
      label +
      ' is the current section. Review each control’s description before changing it. Availability depends on the active Bit, device and configuration.'
  )
}

// Labels and reference text come only from built-in routes, tabs and tutorials.
// Private session IDs, item selections, arbitrary query parameters and DOM text stay out.
function sectionReference(pathname: string, search: string, mode: InterfaceMode): GuideReference {
  const params = new URLSearchParams(search)

  if (pathname === '/capabilities') {
    return capabilityTabs.get(params.get('tab') ?? '') ?? skills
  }

  if (pathname === '/artifacts') {
    const filter = artifactFilters.get(params.get('tab') ?? '')

    return filter
      ? reference(
          artifacts.id + ':' + filter,
          'Artifacts / ' + filter,
          'This tab shows ' + filter.toLowerCase() + '. ' + artifacts.reference
        )
      : artifacts
  }

  if (pathname === '/command-center') {
    const requested = params.get('section') ?? ''
    const section = commandSections.has(requested) ? requested : 'sessions'

    return reference('command-center:' + section, 'Command Center / ' + section, commandSections.get(section)!)
  }

  if (pathname === '/settings') {
    return settingsReference(params, mode)
  }

  const known = routes.get(pathname)

  if (known) {
    return known
  }

  try {
    return routeSessionId(pathname) ? chat : unknown
  } catch {
    return unknown
  }
}

export function guideReference(
  pathname: string,
  search: string,
  step?: { tutorialId: string; stepIndex: number },
  mode: InterfaceMode = $interfaceMode.get()
): GuideReference {
  const section = sectionReference(pathname, search, mode)

  if (!step || !Number.isInteger(step.stepIndex)) {
    return section
  }

  const tutorial = tutorials.find(item => item.id === step.tutorialId)
  const active = tutorial?.steps[step.stepIndex]

  if (!tutorial || !active?.title || !active.navigate) {
    return section
  }

  const [target, query = ''] = active.navigate.split('?')
  const targetSection = sectionReference(target, query, mode)

  // The artifacts walkthrough can be resumed with any of its type tabs selected.
  if (section.id.split(':')[0] !== targetSection.id && section.id !== targetSection.id) {
    return section
  }

  return reference(
    section.id + '/step/' + tutorial.id + '/' + step.stepIndex,
    section.label + ' / ' + active.title,
    active.title + '. ' + active.text + '\n' + section.reference
  )
}

const guidedMode =
  'The walkthrough switch enables local guided tours for this Bit. Choose a tour to start it. The switch itself does not send a chat message or run a tool.'

const effects = new Map([
  [
    'skills',
    'Turning on the individual skill switch makes that installed skill’s instructions available to the selected Bit in new chats. Turning it off removes them from new chats. Review any tool access the skill needs separately.'
  ],
  ['toolsets', tools.reference],
  ['cron', jobs.reference],
  ['guided-mode', guidedMode]
])

const topics = new Map([
  ['skill', skills],
  ['skills', skills],
  ['toolset', tools],
  ['toolsets', tools],
  ['connector', connectors],
  ['connectors', connectors],
  ['plugin', plugins],
  ['plugins', plugins],
  ['artifacts', artifacts],
  ['scheduled job', jobs],
  ['scheduled jobs', jobs],
  ['billing', billing]
])

export function localGuideAnswer(context: GuideReference, question: string, previousTopic?: string): LocalGuideAnswer {
  const ask = searchFold(question)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^please /, '')

  const section = context.id.split('/step/')[0]
  const answered = (text: string, topic = section): LocalGuideAnswer => ({ text, topic, covered: true })

  const missing = (): LocalGuideAnswer => ({
    text: 'The built-in guide does not cover that question for this section.',
    covered: false
  })

  if (
    /^(?:what can i do here|where am i|explain this (?:page|section|step|screen)|what (?:is|does) this (?:step|screen|section|page)(?: do| for)?|what (?:should|can) i do next|what is highlighted)$/.test(
      ask
    )
  ) {
    return context.id === 'unknown' ? missing() : answered(context.reference)
  }

  if (
    /^(?:(?:what (?:is|does)|explain|how does) (?:the )?)?(?:guided mode|walkthrough switch)(?: do| work)?$/.test(ask)
  ) {
    return answered(guidedMode, 'guided-mode')
  }

  const named =
    /^(?:(?:what (?:is|are)|explain|how (?:do i use|does|do)) (?:a |an |the |this )?)?(.+?)(?: work)?$/.exec(ask)

  const topicGuide = named && topics.get(named[1])

  if (topicGuide) {
    return answered(topicGuide.reference, topicGuide.id)
  }

  if (
    /^(?:what does (?:it|this switch|this control) do|what happens (?:if|when) i (?:enable|disable|pause|resume|turn on|turn off) (?:it|this|that)|what happens (?:if|when) i turn (?:it|this|that) (?:on|off))$/.test(
      ask
    )
  ) {
    const topic = previousTopic ?? section
    const effect = effects.get(topic)

    return effect
      ? answered(effect, topic)
      : answered('Which control do you mean? Tell me the label beside the switch or button.')
  }

  if (
    /^(?:(?:how (?:do|can) i|what happens (?:if|when) i) )?(?:enable|disable|turn on|turn off) (?:this |the |an? )?(?:installed )?(?:skill|toolset|guided mode)$/.test(
      ask
    )
  ) {
    const topic = ask.endsWith('guided mode') ? 'guided-mode' : ask.endsWith('skill') ? 'skills' : 'toolsets'

    return answered(effects.get(topic)!, topic)
  }

  if (/^(?:how do i use it|how does it work|what are the next steps|what should i check first)$/.test(ask)) {
    const prior = previousTopic && effects.get(previousTopic)

    if (prior) {
      return answered(prior, previousTopic)
    }

    if (context.id !== 'unknown') {
      return answered(context.reference)
    }
  }

  if (/^(?:is (?:it|this) enabled|am i connected|do i have permission|is this configured)$/.test(ask)) {
    return answered(
      'I cannot see your live configuration or permissions. Check the status of the control in this section for the selected Bit and device.'
    )
  }

  return missing()
}
