import { ARTIFACTS_ROUTE, CAPABILITIES_ROUTE, NEW_CHAT_ROUTE, SETTINGS_ROUTE } from '@/app/routes'
import type { TourStep } from '@/lib/tour/engine'

interface Tutorial {
  id: string
  title: string
  steps: TourStep[]
}

function step(title: string, text: string, navigate: string, selector: string): TourStep {
  return { navigate, selector, text, title }
}

// Curated, local explanations only. A walkthrough never clicks a target, sends
// a prompt, installs a package, changes the model or grants service access.
export const tutorials: Tutorial[] = [
  {
    id: 'first-chat',
    title: 'Write your first message',
    steps: [
      step(
        'Write one small request',
        'This is where you write to Hebri. After the walkthrough, try “Turn these notes into a three-item checklist.” Add only information you intend to share with your chosen model.',
        NEW_CHAT_ROUTE,
        '[data-tour="composer"] [data-slot="composer-rich-input"]'
      ),
      step(
        'Send when you are ready',
        'Choose Finish to return to your chat. Your draft stays in the message box. Choose Send yourself when ready; a normal chat can use your plan or provider.',
        NEW_CHAT_ROUTE,
        '[data-tour="composer"]'
      )
    ]
  },
  {
    id: 'capability-skills',
    title: 'Explore skills',
    steps: [
      step(
        'Find a skill',
        'Skills give your Bit instructions for particular tasks. Search for a task such as research. If nothing is listed, check the selected Bit and its connection.',
        CAPABILITIES_ROUTE + '?tab=skills',
        '[data-tour="capability-page"] input'
      ),
      step(
        'Review before enabling',
        'Select a skill to read its instructions and prerequisites. Enable only skills you trust for the intended Bit. Changes take effect in new chats; this walkthrough changes nothing.',
        CAPABILITIES_ROUTE + '?tab=skills',
        '[data-tour="capability-page"]'
      )
    ]
  },
  {
    id: 'connector',
    title: 'Review an app connection',
    steps: [
      step(
        'Check service availability and access',
        'Skills & apps lists connections available to the selected Bit. A listing does not mean it is connected or approved for your account. Open the service yourself and review its permissions. Managed services need separate Synapsek availability and Bit consent; direct MCP servers have their own setup.',
        CAPABILITIES_ROUTE + '?tab=connectors',
        '[data-tour="capability-page"]'
      )
    ]
  },
  {
    id: 'plugins',
    title: 'Review a plugin',
    steps: [
      step(
        'Inspect before installing',
        'Plugins can run code. Review the publisher, source, required credentials and permissions before installing or enabling one. This walkthrough does not install anything or change your existing plugins.',
        CAPABILITIES_ROUTE + '?tab=plugins',
        '[data-tour="capability-page"]'
      )
    ]
  },
  {
    id: 'artifacts',
    title: 'Find generated files',
    steps: [
      step(
        'Browse artifacts',
        'Artifacts gathers indexed outputs such as files, images and links. An empty list means no indexed results are available in this view yet.',
        ARTIFACTS_ROUTE,
        '[data-tour="artifact-page"]'
      ),
      step(
        'Narrow the list',
        'Use the type tabs to filter results. After Finish, select an entry to inspect it. Files on another device may require that device to be available.',
        ARTIFACTS_ROUTE,
        '[data-tour="page-tabs"]'
      )
    ]
  },
  {
    id: 'account',
    title: 'Use your Synapsek account',
    steps: [
      step(
        'Connect and check usage',
        'Sign in and complete device approval yourself. Signing in alone does not switch your model: use “Use Synapsek for new chats” when you want Synapsek Auto. Your plan must permit use. This page shows tokens used this month and, if bought separately, purchased credits remaining. Your own provider remains an option.',
        SETTINGS_ROUTE + '?tab=billing',
        '[data-tour="synapsek-account"]'
      )
    ]
  }
]
