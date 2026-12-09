import { useStore } from '@nanostores/react'
import { type FormEvent, useEffect, useId, useRef } from 'react'
import { useLocation } from 'react-router'

import { Button } from '@/components/ui/button'
import { $interfaceMode } from '@/store/interface-mode'

import { guideReference, localGuideAnswer } from './guide-reference'
import { useGuideSession } from './help-state'
import { useTutorial } from './tutorials'

export function GuideQuestions() {
  const session = useGuideSession()
  const { pathname, search } = useLocation()
  const { pausedStep } = useTutorial()
  const mode = useStore($interfaceMode)
  const section = guideReference(pathname, search, pausedStep, mode)
  // A chat ID may appear in the pathname. It separates local drafts and is never sent to the model.
  const thread = session.conversation(JSON.stringify([pathname, section.id]))
  const turns = useStore(thread.turns)
  const draft = useStore(thread.draft)
  const last = turns.at(-1)
  const shared = turns.findLast(turn => turn.model)
  const field = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const disclosureId = useId()

  useEffect(() => {
    if (log.current) {
      log.current.scrollTop = log.current.scrollHeight
    }
  }, [turns])

  function submit(event: FormEvent) {
    event.preventDefault()
    const question = thread.draft.get().trim()

    if (!question || !session.isCurrentOwner()) {
      return
    }

    const history = thread.turns.get()
    const previousTopic = history.at(-1)?.local.topic
    const local = localGuideAnswer(section, question, previousTopic)
    thread.turns.set([...history.slice(-29), { id: crypto.randomUUID(), question, local }])
    thread.draft.set('')
    field.current?.focus()
  }

  async function lookup() {
    const turn = thread.turns.get().at(-1)

    if (
      !turn ||
      turn.id !== last?.id ||
      turn.local.covered ||
      turn.model ||
      thread.request ||
      !session.isCurrentOwner()
    ) {
      return
    }

    const request = new AbortController()
    thread.request = request

    const update = (status?: 'pending' | 'failed', model?: string) => {
      thread.turns.set(thread.turns.get().map(item => (item.id === turn.id ? { ...item, status, model } : item)))
    }

    update('pending')

    try {
      const { askGuideModel } = await import('./guide-model')

      if (request.signal.aborted || !session.isCurrentOwner()) {
        return
      }

      const previous = shared?.model ? { question: shared.question, answer: shared.model } : undefined
      const model = await askGuideModel(section, turn.question, previous, request.signal)

      if (!request.signal.aborted) {
        update(undefined, model)
      }
    } catch {
      if (!request.signal.aborted) {
        update('failed')
      }
    } finally {
      thread.request = null
    }
  }

  return (
    <section aria-label="Section questions" className="grid gap-2">
      <h3 className="font-medium">{section.label}</h3>
      <div
        aria-label="Guide Me conversation"
        aria-live="polite"
        className="max-h-48 space-y-3 overflow-y-auto text-sm"
        ref={log}
        role="log"
      >
        {turns.map(turn => (
          <div className="space-y-1" key={turn.id}>
            <p className="break-words font-medium">{turn.question}</p>
            <p className="whitespace-pre-line break-words">{turn.local.text}</p>
            {turn.status === 'pending' && <p role="status">Waiting for the configured provider…</p>}
            {turn.status === 'failed' && (
              <p role="alert">
                The provider couldn’t answer. Check your connection and provider settings, or try again.
              </p>
            )}
            {turn.model && (
              <p className="whitespace-pre-line break-words">
                <strong>Model answer</strong>
                <br />
                {turn.model}
              </p>
            )}
          </div>
        ))}
      </div>
      {last && !last.local.covered && !last.model && last.status !== 'pending' && (
        <div className="grid justify-items-start gap-1 text-sm">
          <p id={disclosureId}>
            This sends your question and the built-in section guide
            {shared ? ', plus the last question and reply you shared with the model in this section,' : ''} to your
            configured provider. It may use tokens.
          </p>
          <Button
            aria-describedby={disclosureId}
            disabled={turns.some(turn => turn.status === 'pending')}
            onClick={() => void lookup()}
            size="sm"
            type="button"
            variant="outline"
          >
            Ask configured model once
          </Button>
        </div>
      )}
      <form className="flex items-center gap-2" onSubmit={submit}>
        <input
          aria-label="Ask about this section"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm"
          maxLength={1200}
          onChange={event => thread.draft.set(event.target.value)}
          placeholder="Ask about this section…"
          ref={field}
          value={draft}
        />
        <Button disabled={!draft.trim()} size="sm" type="submit">
          Ask
        </Button>
      </form>
    </section>
  )
}
