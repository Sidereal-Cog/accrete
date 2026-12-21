/**
 * The sorting engine: decides which tab group a tab belongs in and moves it
 * there, across windows if needed. Used for a tab's one automatic sort and
 * for Sort All Tabs. Chrome/Brave only, because it relies on the tabGroups API.
 */
import browser from 'webextension-polyfill'
import type { Tabs } from 'webextension-polyfill'
import {
  getGroupId,
  getTabGroups,
  getTabsGroup,
  TAB_GROUP_ID_NONE,
} from '../shared/chromeTabGroups'
import { extractDomain, matchRule } from '../shared/matching'
import type { ExtensionSettings } from '../shared/types'

/** Options for a single `sortTab` call. */
export interface SortOptions {
  /** If the tab was active and moves to another window, focus that window and the tab. */
  focus: boolean
}

/**
 * Ids of the normal, non-incognito windows. Tabs can only be grouped in normal
 * windows, and incognito tabs can't join groups in regular windows, so the
 * sorter only looks at these.
 */
async function getNormalWindowIds(): Promise<Set<number>> {
  const windows = await browser.windows.getAll({ windowTypes: ['normal'] })
  const ids = new Set<number>()
  for (const win of windows) {
    if (win.id !== undefined && !win.incognito) ids.add(win.id)
  }
  return ids
}

/**
 * Runs `fn`, retrying briefly if Chrome refuses the edit because the user is
 * dragging a tab. Any other error, or the last failed attempt, is rethrown.
 */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      // The regex matches Chrome's "Tabs cannot be edited right now (user may be
      // dragging a tab)." Up to 5 tries, 150 ms apart: long enough for a quick
      // drag to finish, short enough that a stuck one fails fast.
      if (attempt >= 4 || !/cannot be edited right now|dragging/i.test(message)) throw err
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
  }
}

/**
 * Moves a tab into the group it belongs in. Returns true if the tab moved,
 * including when a new group was created for it.
 *
 * 1. A matching rule (first in list order) sends it to the group with that
 *    title, preferring the tab's own window, or creates the group there.
 * 2. Otherwise, with Sort by Domain on, it joins a group that already holds a
 *    tab from the same domain, preferring the tab's own window.
 *
 * Pinned, incognito and non-http(s) tabs are never moved.
 *
 * @param tab Tab to sort, as last reported by the browser.
 * @param settings Current settings (rules and the Sort by Domain switch).
 * @param options See `SortOptions`.
 */
export async function sortTab(
  tab: Tabs.Tab,
  settings: ExtensionSettings,
  options: SortOptions
): Promise<boolean> {
  const tabGroups = getTabGroups()
  const groupTabs = getTabsGroup()
  if (!tabGroups || !groupTabs) return false

  const tabId = tab.id
  const windowId = tab.windowId
  if (tabId === undefined || windowId === undefined || tab.pinned || tab.incognito) return false

  const domain = extractDomain(tab.url)
  if (!domain) return false

  const normalWindows = await getNormalWindowIds()
  if (!normalWindows.has(windowId)) return false

  let targetGroupId: number | undefined
  let targetWindowId: number | undefined

  const rule = matchRule(tab.url, settings.rules)
  if (rule) {
    const groups = (await tabGroups.query({})).filter(
      (g) => g.title === rule.groupName && normalWindows.has(g.windowId)
    )
    const group = groups.find((g) => g.windowId === windowId) ?? groups[0]
    if (!group) {
      // No group with this title anywhere: create it around the tab, in the tab's window.
      const newGroupId = await withRetry(() =>
        groupTabs({ tabIds: [tabId], createProperties: { windowId } })
      )
      await tabGroups.update(newGroupId, {
        title: rule.groupName,
        ...(rule.color ? { color: rule.color } : {}),
      })
      return true
    }
    targetGroupId = group.id
    targetWindowId = group.windowId
  } else if (settings.sortByDomain) {
    const candidates = (await browser.tabs.query({})).filter(
      (t) =>
        t.id !== tabId &&
        t.windowId !== undefined &&
        normalWindows.has(t.windowId) &&
        getGroupId(t) !== TAB_GROUP_ID_NONE &&
        extractDomain(t.url) === domain
    )
    const match = candidates.find((t) => t.windowId === windowId) ?? candidates[0]
    if (match) {
      targetGroupId = getGroupId(match)
      targetWindowId = match.windowId
    }
  }

  if (targetGroupId === undefined || targetWindowId === undefined) return false
  if (getGroupId(tab) === targetGroupId) return false

  const crossWindow = targetWindowId !== windowId
  if (crossWindow) {
    // Move to the end of the target window first, then join the group there.
    // Each step is retried on its own.
    await withRetry(() => browser.tabs.move(tabId, { windowId: targetWindowId, index: -1 }))
  }
  await withRetry(() => groupTabs({ tabIds: [tabId], groupId: targetGroupId }))

  // Follow the tab the user is looking at, so it doesn't vanish into another window.
  if (options.focus && crossWindow && tab.active) {
    await browser.windows.update(targetWindowId, { focused: true })
    await browser.tabs.update(tabId, { active: true })
  }
  return true
}

/**
 * Sorts the given tabs one at a time, in order, so a group created for one
 * tab is found by the next tab that matches the same rule. Never changes the
 * focused window or active tab. A tab that fails to sort is logged and
 * skipped. Returns how many tabs moved.
 */
export async function sortTabs(tabs: Tabs.Tab[], settings: ExtensionSettings): Promise<number> {
  let moved = 0
  for (const tab of tabs) {
    try {
      if (await sortTab(tab, settings, { focus: false })) moved++
    } catch (err) {
      console.warn('[accrete] could not sort tab', tab.id, err)
    }
  }
  return moved
}
