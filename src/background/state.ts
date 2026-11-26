import browser from 'webextension-polyfill'

// Per-browser-session bookkeeping, kept in storage.session so it survives the
// MV3 service worker being suspended. storage.session is cleared when the
// browser closes and when the extension is installed, updated, reloaded or
// re-enabled, which is exactly when startup settling should run again.

const KEY = 'accrete:session'

export interface SessionState {
  /** Set once startup settling has finished for this browser session. */
  initialized: boolean
  /** Hard deadline (ms epoch) for settling, so a restarted worker can finish it. */
  settleDeadline: number | null
  /** Tabs that have had their one automatic sort (or were exempted from it). */
  seenTabs: Record<string, true>
  /** Group a tab was created in by the browser (opened from a link inside a group). */
  openerGrouped: Record<string, number>
}

function defaults(): SessionState {
  return { initialized: false, settleDeadline: null, seenTabs: {}, openerGrouped: {} }
}

let loading: Promise<SessionState> | null = null
let writing: Promise<void> = Promise.resolve()

/** Read-only view of the state. Mutate it only through `mutate()`. */
export function getState(): Promise<SessionState> {
  loading ??= browser.storage.session
    .get(KEY)
    .then((result) => ({ ...defaults(), ...(result[KEY] as Partial<SessionState> | undefined) }))
  return loading
}

/**
 * Applies a synchronous change to the cached state and persists it. Because
 * the change runs synchronously after the cache resolves, check-and-set
 * logic inside `fn` can't interleave with other handlers.
 */
export async function mutate<T>(fn: (state: SessionState) => T): Promise<T> {
  const state = await getState()
  const result = fn(state)
  const snapshot = structuredClone(state)
  writing = writing
    .then(() => browser.storage.session.set({ [KEY]: snapshot }))
    .catch((err) => console.error('[accrete] failed to save session state', err))
  return result
}
