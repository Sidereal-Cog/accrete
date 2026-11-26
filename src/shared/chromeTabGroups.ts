import browser from 'webextension-polyfill'
import type { Tabs } from 'webextension-polyfill'
import type { GroupColor } from './types'

// Chrome's tabGroups API and tabs.group() aren't in the webextension-polyfill
// types. The polyfill passes unknown namespaces straight through to `chrome.*`,
// which returns promises in MV3.

export const TAB_GROUP_ID_NONE = -1

export interface ChromeTabGroup {
  id: number
  windowId: number
  title?: string
  color: GroupColor
  collapsed: boolean
}

interface ChromeEvent<T extends (...args: never[]) => void> {
  addListener(callback: T): void
  removeListener(callback: T): void
}

type TabGroupListener = (group: ChromeTabGroup) => void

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

export type TabsGroupFn = (options: {
  tabIds: number | number[]
  groupId?: number
  createProperties?: { windowId?: number }
}) => Promise<number>

export function getTabGroups(): TabGroupsApi | undefined {
  return (browser as unknown as { tabGroups?: TabGroupsApi }).tabGroups
}

export function getTabsGroup(): TabsGroupFn | undefined {
  return (browser.tabs as unknown as { group?: TabsGroupFn }).group
}

export function getGroupId(tab: Tabs.Tab): number {
  return (tab as unknown as { groupId?: number }).groupId ?? TAB_GROUP_ID_NONE
}
