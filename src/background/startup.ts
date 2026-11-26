import browser from 'webextension-polyfill'
import { getState, mutate } from './state'

// When the browser starts it restores tabs and windows in a burst. Until that
// burst goes quiet, Accrete doesn't sort anything. When it settles, every open
// tab is marked as already seen, so restored tabs (including lazy-loaded ones
// that load later) are never auto-sorted.
//
// The same settling runs whenever session state is empty: browser startup,
// extension install/update/reload, or re-enabling the extension.

const QUIET_MS = 3_000
const MAX_SETTLE_MS = 30_000

let active = false
let quietTimer: ReturnType<typeof setTimeout> | undefined
let capTimer: ReturnType<typeof setTimeout> | undefined
let finishing: Promise<void> | null = null

let resolveSettled: () => void = () => {}
const settled = new Promise<void>((resolve) => {
  resolveSettled = resolve
})

export function initStartupSettling(): void {
  void begin().catch((err) => console.error('[accrete] startup settling failed', err))
}

async function begin(): Promise<void> {
  const state = await getState()
  if (state.initialized) {
    resolveSettled()
    return
  }

  let deadline = state.settleDeadline
  if (deadline === null) {
    const newDeadline = Date.now() + MAX_SETTLE_MS
    deadline = newDeadline
    await mutate((s) => {
      s.settleDeadline = newDeadline
    })
  }

  active = true
  const remaining = deadline - Date.now()
  if (remaining <= 0) {
    await finish()
    return
  }
  capTimer = setTimeout(() => void finish(), remaining)
  bumpQuietTimer()
}

function bumpQuietTimer(): void {
  clearTimeout(quietTimer)
  quietTimer = setTimeout(() => void finish(), QUIET_MS)
}

/** Call on every tab/window event; restarts the quiet window while settling. */
export function noteActivity(): void {
  if (active) bumpQuietTimer()
}

function finish(): Promise<void> {
  finishing ??= doFinish()
  return finishing
}

async function doFinish(): Promise<void> {
  clearTimeout(quietTimer)
  clearTimeout(capTimer)
  const tabs = await browser.tabs.query({})
  await mutate((s) => {
    for (const tab of tabs) {
      if (tab.id !== undefined) s.seenTabs[tab.id] = true
    }
    s.openerGrouped = {}
    s.initialized = true
    s.settleDeadline = null
  })
  active = false
  console.info('[accrete] startup settled', { tabs: tabs.length })
  resolveSettled()
}

export async function isSettling(): Promise<boolean> {
  return !(await getState()).initialized
}

export async function whenSettled(): Promise<void> {
  if (await isSettling()) await settled
}
