/**
 * Typed access to Chrome's tab group APIs: `chrome.tabGroups`, `tabs.group()`
 * and `tab.groupId`.
 *
 * These aren't in the webextension-polyfill types. The polyfill passes unknown
 * namespaces straight through to `chrome.*`, which returns promises in MV3.
 * Each getter returns `undefined` in browsers without the API.
 */
import browser from 'webextension-polyfill'
import type { Tabs } from 'webextension-polyfill'
import type { GroupColor } from './types'

/** Group id of an ungrouped tab. Same value as `chrome.tabGroups.TAB_GROUP_ID_NONE`. */
export const TAB_GROUP_ID_NONE = -1

/** A tab group as returned by `chrome.tabGroups` (only the fields Accrete reads). */
export interface ChromeTabGroup {
  id: number
  windowId: number
  /** Empty or missing for an unnamed group. */
  title?: string
  color: GroupColor
  collapsed: boolean
}

/** Minimal shape of a `chrome.events.Event`. */
interface ChromeEvent<T extends (...args: never[]) => void> {
  addListener(callback: T): void
  removeListener(callback: T): void
}

type TabGroupListener = (group: ChromeTabGroup) => void

/** The parts of `chrome.tabGroups` Accrete uses. */
export interface TabGroupsApi {
  query(queryInfo: { windowId?: number }): Promise<ChromeTabGroup[]>
  update(
    groupId: number,
    updateProperties: { title?: string; color?: GroupColor }
  ): Promise<ChromeTabGroup | undefined>
  onCreated: ChromeEvent<TabGroupListener>
  onUpdated: ChromeEvent<TabGroupListener>
  onRemoved: ChromeEvent<TabGroupListener>
}

/**
 * `chrome.tabs.group()`: adds tabs to `groupId`, or to a new group in
 * `createProperties.windowId` when no group is given. Resolves to the group id.
 */
export type TabsGroupFn = (options: {
  tabIds: number | number[]
  groupId?: number
  createProperties?: { windowId?: number }
}) => Promise<number>

/** `chrome.tabGroups`, or `undefined` where tab groups aren't supported. */
export function getTabGroups(): TabGroupsApi | undefined {
  return (browser as unknown as { tabGroups?: TabGroupsApi }).tabGroups
}

/** `chrome.tabs.group`, or `undefined` where tab groups aren't supported. */
export function getTabsGroup(): TabsGroupFn | undefined {
  return (browser.tabs as unknown as { group?: TabsGroupFn }).group
}

/** The tab's group id, or `TAB_GROUP_ID_NONE` if it's ungrouped or the browser has no groups. */
export function getGroupId(tab: Tabs.Tab): number {
  return (tab as unknown as { groupId?: number }).groupId ?? TAB_GROUP_ID_NONE
}
