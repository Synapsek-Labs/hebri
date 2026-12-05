import { useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog'

import { useHelpState } from './help-state'
import { tutorials } from './tutorial-library'
import { useTutorial } from './tutorials'

export function WalkthroughList({ onChoose }: { onChoose?: (id: string) => void }) {
  const { enabled, progress, start } = useTutorial()
  const { setGuided } = useHelpState()

  if (!enabled) {
    return <Button onClick={() => setGuided(true)}>Turn on Guided Mode</Button>
  }

  return (
    <div className="flex flex-col gap-2">
      {tutorials.map(tutorial => {
        const index = progress(tutorial.id)
        const label = `${index ? 'Resume' : 'Start'} ${tutorial.title}`

        return (
          <Button
            aria-label={label}
            className="h-auto justify-start whitespace-normal text-left"
            key={tutorial.id}
            onClick={() => (onChoose ?? start)(tutorial.id)}
            variant="outline"
          >
            {tutorial.title}
            {index ? ` · Resume at step ${index + 1}` : ''}
          </Button>
        )
      })}
    </div>
  )
}

export function GuideMenu() {
  const [open, setOpen] = useState(false)
  const launching = useRef(false)
  const { start } = useTutorial()
  const { guided, setGuided } = useHelpState()

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button data-guide-menu="" size="sm" variant="ghost">
          <Codicon name="question" /> Guide me
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto"
        onCloseAutoFocus={event => {
          if (launching.current) {
            event.preventDefault()
            launching.current = false
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Learn Hebri</DialogTitle>
          <DialogDescription>
            Local walkthroughs show you the controls. They do not send messages, spend model tokens or make changes for
            you. Guides are currently in English.
          </DialogDescription>
        </DialogHeader>
        <WalkthroughList
          onChoose={id => {
            launching.current = true
            setOpen(false)
            start(id)
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <input checked={guided} onChange={event => setGuided(event.target.checked)} type="checkbox" />
          Enable walkthroughs for this Bit
        </label>
      </DialogContent>
    </Dialog>
  )
}
