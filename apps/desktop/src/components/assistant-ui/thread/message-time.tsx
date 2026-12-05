import { useAuiState } from '@assistant-ui/react'

import { useI18n } from '@/i18n'
import { fmtDateTime } from '@/lib/time'

import { formatMessageTimestamp } from './timestamp'

/** Ordinary chat clock, independent of the optional detailed tool timeline. */
export function MessageTime({ completed = false }: { completed?: boolean }) {
  const { t } = useI18n()

  const seconds = useAuiState(
    s => s.message.metadata?.custom?.[completed ? 'timelineCompletedAt' : 'timelineTimestamp']
  )

  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return null
  }
  const date = new Date(seconds * 1000)

  if (Number.isNaN(date.getTime())) {
    return null
  }
  const label = formatMessageTimestamp(date, t.assistant.thread)

  return (
    <time
      className="text-[0.6875rem] leading-5 tabular-nums text-muted-foreground"
      data-slot="message-time"
      dateTime={date.toISOString()}
      title={fmtDateTime.format(date)}
    >
      {completed ? t.assistant.thread.turnFinishedAt(label) : label}
    </time>
  )
}
