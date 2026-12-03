/**
 * Startup settling: holds off all automatic sorting while the browser
 * restores its session.
 *
 * When the browser starts it restores tabs and windows in a burst. Until that
 * burst goes quiet, Accrete doesn't sort anything. When it settles, every open
 * tab is marked as already seen, so restored tabs (including lazy-loaded ones
 * that load later) are never auto-sorted.
 *
 * The same settling runs whenever session state is empty: browser startup,
 * extension install/update/reload, or re-enabling the extension.
 */
import browser from 'webextension-polyfill'
import { getState, mutate } from './state'

/** Settling ends once tab/window events have been quiet this long. */
const QUIET_MS = 3_000
/** ...or after this long at most, even if events keep coming. */
const MAX_SETTLE_MS = 30_000

/** True while this worker instance is timing a settle; gates `noteActivity`. */
let active = false
let quietTimer: ReturnType<typeof setTimeout> | undefined
let capTimer: ReturnType<typeof setTimeout> | undefined
/** The one in-flight finish, shared so the quiet and cap timers can't both run it. */
let finishing: Promise<void> | null = null

// Resolves once settling is done (or was already done when the worker woke).
// `whenSettled` waits on it.
let resolveSettled: () => void = () => {}
const settled = new Promise<void>((resolve) => {
  resolveSettled = resolve
})

/**
 * Starts settling if this browser session hasn't settled yet. Call once, at
 * worker startup. Errors are logged, not thrown.
 */
export function initStartupSettling(): void {
  void begin().catch((err) => console.error('[accrete] startup settling failed', err))
}

/**
 * Starts the quiet and cap timers. The cap's deadline is saved in session
 * state, so if the MV3 worker is suspended and restarted mid-settle, the new
 * instance keeps the original deadline instead of starting a fresh 30 s.
 */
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

/** Restarts the quiet-period countdown. */
function bumpQuietTimer(): void {
  clearTimeout(quietTimer)
  quietTimer = setTimeout(() => void finish(), QUIET_MS)
}

/** Call on every tab/window event; restarts the quiet window while settling. */
export function noteActivity(): void {
  if (active) bumpQuietTimer()
}

/** Ends settling. Safe to call more than once: later calls share the first run. */
function finish(): Promise<void> {
  finishing ??= doFinish()
  return finishing
}

/**
 * Marks every open tab as seen, clears opener bookkeeping gathered during the
 * restore, and flags the session as initialized so sorting can begin.
 */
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

/** True until startup settling has finished for this browser session. */
export async function isSettling(): Promise<boolean> {
  return !(await getState()).initialized
}

/** Resolves once startup settling has finished (immediately if it already has). */
export async function whenSettled(): Promise<void> {
  if (await isSettling()) await settled
}
