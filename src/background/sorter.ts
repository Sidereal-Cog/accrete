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

export interface SortOptions {
  /** If the tab was active and moves to another window, focus that window and the tab. */
  focus: boolean
}

async function getNormalWindowIds(): Promise<Set<number>> {
  const windows = await browser.windows.getAll({ windowTypes: ['normal'] })
  const ids = new Set<number>()
  for (const win of windows) {
    if (win.id !== undefined && !win.incognito) ids.add(win.id)
  }
  return ids
}

/** Chrome refuses tab edits while the user is dragging a tab; retry briefly. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (attempt >= 4 || !/cannot be edited right now|dragging/i.test(message)) throw err
      await new Promise((resolve) => setTimeout(resolve, 150))
    }
  }
}

/**
 * Moves a tab into the group it belongs in. Returns true if the tab moved.
 *
 * 1. A matching rule (first in list order) sends it to the group with that
 *    title, preferring the tab's own window, or creates the group there.
 * 2. Otherwise, with Sort by Domain on, it joins a group that already holds a
 *    tab from the same domain, preferring the tab's own window.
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
    await withRetry(() => browser.tabs.move(tabId, { windowId: targetWindowId, index: -1 }))
  }
  await withRetry(() => groupTabs({ tabIds: [tabId], groupId: targetGroupId }))

  if (options.focus && crossWindow && tab.active) {
    await browser.windows.update(targetWindowId, { focused: true })
    await browser.tabs.update(tabId, { active: true })
  }
  return true
}

/**
 * Sorts the given tabs one at a time, in order, so a group created for one
 * tab is found by the next tab that matches the same rule. Never changes the
 * focused window or active tab. Returns how many tabs moved.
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
