import { act, cleanup, render } from '@testing-library/react'
import { atom } from 'nanostores'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { paneMirror } from '@/app/chat/pane-mirror'
import { registry } from '@/contrib/registry'
import { stubResizeObserver } from '@/test/jsdom'

import { resetRememberedActivePanes, setWorkspaceScope } from '../../workspace-scope'
import { group } from '../model'
import {
  $layoutTree,
  activateTreeTabSlot,
  closeFocusedSessionTab,
  closeOtherTreeTabs,
  closeTreeTabsToRight,
  isPaneVisible,
  noteActiveTreeGroup,
  registerPaneCloser,
  shownPanesInGroup,
  treeTabCloseTargets
} from '../store'

import { TreeGroup } from './tree-group'

const disposers: (() => void)[] = []
const alpha = 'bot:local::writer'
const beta = 'bot:remote::writer'
const ids = ['workspace', 'session-tile:a1', 'session-tile:b1', 'session-tile:a2']

beforeEach(() => {
  stubResizeObserver()
  vi.stubGlobal('CSS', { escape: (value: string) => value })
  resetRememberedActivePanes()
  setWorkspaceScope('sessions')
  ids.forEach((id, index) => {
    disposers.push(
      registry.register({
        area: 'panes',
        id,
        title: id,
        data: {
          placement: 'main',
          uncloseable: index === 0,
          workspaceScope:
            index === 0
              ? { workspaceMode: 'sessions' }
              : {
                  workspaceMode: 'bots',
                  workspaceOwnerKey: index === 2 ? beta : alpha
                }
        },
        render: () => <div data-chat-content={id}>{id} content</div>
      })
    )
  })
})

afterEach(() => {
  cleanup()
  disposers.splice(0).forEach(dispose => dispose())
  $layoutTree.set(null)
  setWorkspaceScope('sessions')
  vi.unstubAllGlobals()
})

describe('Bit session tab isolation', () => {
  it('shows both selected-owner sessions, hides a same-name remote Bit, and restores on A → B → A', () => {
    const node = group(ids, { id: 'scope-main', active: 'session-tile:a2', tabStrip: 'always' })
    $layoutTree.set(node)
    setWorkspaceScope('bots', alpha)
    const view = render(<TreeGroup node={node} />)

    const tabs = () =>
      [...view.container.querySelectorAll('[data-tree-tab]')].map(el => el.getAttribute('data-tree-tab'))

    expect(tabs()).toEqual(['session-tile:a1', 'session-tile:a2'])
    expect(view.container.querySelector('[data-chat-content="session-tile:a2"]')).not.toBeNull()
    act(() => setWorkspaceScope('bots', beta))
    expect(tabs()).toEqual(['session-tile:b1'])
    expect(view.container.querySelector('[data-chat-content="session-tile:a2"]')?.closest('[inert]')).not.toBeNull()
    act(() => setWorkspaceScope('bots', alpha))
    expect(tabs()).toEqual(['session-tile:a1', 'session-tile:a2'])
    expect(view.container.querySelector('[data-tree-tab="session-tile:a2"]')?.getAttribute('aria-selected')).toBe(
      'true'
    )
    act(() => setWorkspaceScope('sessions'))
    expect(tabs()).toEqual(['workspace'])
    expect(registry.getArea('panes').filter(p => ids.includes(p.id))).toHaveLength(4)
  })

  it('keyboard slots and close-other/right commands use only the selected Bit', () => {
    const node = group(ids, { id: 'scope-main', active: 'session-tile:a1' })
    $layoutTree.set(node)
    noteActiveTreeGroup(node.id)
    setWorkspaceScope('bots', alpha)
    const closed: string[] = []
    ids.slice(1).forEach(id => registerPaneCloser(id, () => closed.push(id)))
    expect(shownPanesInGroup(node)).toEqual(['session-tile:a1', 'session-tile:a2'])
    expect(isPaneVisible('session-tile:b1')).toBe(false)
    expect(activateTreeTabSlot(2)).toBe('session-tile:a2')
    expect(activateTreeTabSlot(3)).toBeNull()
    expect(treeTabCloseTargets('session-tile:a1')).toEqual({ all: 2, others: 1, right: 1 })
    closeTreeTabsToRight('session-tile:a1')
    expect(closed).toEqual(['session-tile:a2'])
    closed.length = 0
    closeOtherTreeTabs('session-tile:a1')
    expect(closed).not.toContain('session-tile:b1')
    setWorkspaceScope('bots', 'bot:absent')
    expect(closeFocusedSessionTab()).toBe(false)
    expect(closed).not.toContain('session-tile:b1')
  })

  it('updates owner metadata even when a mirrored tab title is unchanged', () => {
    const source = atom([{ id: 'scope-mirror', workspaceOwnerKey: alpha }])
    paneMirror({
      source,
      key: tile => tile.id,
      prefix: 'test-scope',
      minWidth: '20rem',
      title: () => 'Bot Chat',
      close: () => {},
      render: () => null,
      workspaceScope: tile => ({ workspaceMode: 'bots', workspaceOwnerKey: tile.workspaceOwnerKey })
    })()
    setWorkspaceScope('bots', alpha)
    const node = { panes: ['test-scope:scope-mirror'] }
    expect(shownPanesInGroup(node)).toEqual(node.panes)
    source.set([{ id: 'scope-mirror', workspaceOwnerKey: beta }])
    expect(shownPanesInGroup(node)).toEqual([])
    setWorkspaceScope('bots', beta)
    expect(shownPanesInGroup(node)).toEqual(node.panes)
    source.set([])
  })
})
