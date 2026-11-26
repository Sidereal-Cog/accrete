import browser from 'webextension-polyfill'
import type { Tabs } from 'webextension-polyfill'
import { getGroupId, TAB_GROUP_ID_NONE } from '../shared/chromeTabGroups'
import { getHostname } from '../shared/matching'
import { getSettings } from '../shared/storage'
import { SORT_ALL_MESSAGE, type SortAllResponse } from '../shared/types'
import { initBadge } from './badge'
import { sortTab, sortTabs } from './sorter'
import { initStartupSettling, isSettling, noteActivity, whenSettled } from './startup'
import { getState, mutate } from './state'

declare const __FIREFOX__: boolean

type SidePanelAPI = {
  open(options: { windowId?: number; tabId?: number }): Promise<void>
  setOptions(options: { tabId?: number; path?: string; enabled?: boolean }): Promise<void>
  setPanelBehavior(behavior: { openPanelOnActionClick?: boolean }): Promise<void>
}

function getSidePanel(): SidePanelAPI | undefined {
  return (browser as unknown as Record<string, unknown>).sidePanel as SidePanelAPI | undefined
}

// Open side panel on toolbar action click (Chrome); sidebar handled via manifest (Firefox)
if (!__FIREFOX__) {
  const sidePanel = getSidePanel()
  if (sidePanel) {
    sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error)
  }
}

initBadge()

// Tab sorting is Chrome/Brave only for now. All listeners are registered
// synchronously at the top level so the MV3 worker is woken for them.
if (!__FIREFOX__) {
  initStartupSettling()

  browser.tabs.onCreated.addListener((tab) => {
    noteActivity()
    void handleCreated(tab).catch(logError)
  })
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    noteActivity()
    void handleUpdated(tabId, changeInfo, tab).catch(logError)
  })
  browser.tabs.onRemoved.addListener((tabId) => {
    noteActivity()
    void forgetTab(tabId).catch(logError)
  })
  browser.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
    void replaceTab(addedTabId, removedTabId).catch(logError)
  })
  browser.windows.onCreated.addListener(() => noteActivity())

  browser.runtime.onMessage.addListener((message: unknown) => {
    if (message === SORT_ALL_MESSAGE) return handleSortAll()
    return undefined
  })
}

function logError(err: unknown): void {
  console.error('[accrete]', err)
}

/** Remember tabs the browser created inside their opener's group. */
async function handleCreated(tab: Tabs.Tab): Promise<void> {
  const tabId = tab.id
  const groupId = getGroupId(tab)
  if (tabId === undefined || groupId === TAB_GROUP_ID_NONE) return
  if (await isSettling()) return
  await mutate((s) => {
    s.openerGrouped[tabId] = groupId
  })
}

/**
 * Each tab gets exactly one automatic sort, when it first reaches an http(s)
 * URL. After that only Sort All Tabs moves it.
 */
async function handleUpdated(
  tabId: number,
  changeInfo: Tabs.OnUpdatedChangeInfoType,
  tab: Tabs.Tab
): Promise<void> {
  if (await isSettling()) return
  const state = await getState()
  if (state.seenTabs[tabId]) return

  // Grouped by hand before its first sort (e.g. a new-tab page dragged into a
  // group): that counts as its sort. Accrete marks tabs seen before moving
  // them, so its own group changes never reach this point.
  const groupId = (changeInfo as { groupId?: number }).groupId
  if (
    groupId !== undefined &&
    groupId !== TAB_GROUP_ID_NONE &&
    state.openerGrouped[tabId] !== groupId
  ) {
    await mutate((s) => {
      s.seenTabs[tabId] = true
      delete s.openerGrouped[tabId]
    })
    return
  }

  if (!getHostname(tab.url)) return

  const isFirstVisit = await mutate((s) => {
    if (s.seenTabs[tabId]) return false
    s.seenTabs[tabId] = true
    delete s.openerGrouped[tabId]
    return true
  })
  if (!isFirstVisit) return

  const settings = await getSettings()
  if (!settings.enabled) return
  await sortTab(tab, settings, { focus: true })
}

async function forgetTab(tabId: number): Promise<void> {
  const state = await getState()
  if (!state.seenTabs[tabId] && state.openerGrouped[tabId] === undefined) return
  await mutate((s) => {
    delete s.seenTabs[tabId]
    delete s.openerGrouped[tabId]
  })
}

async function replaceTab(addedTabId: number, removedTabId: number): Promise<void> {
  await mutate((s) => {
    if (s.seenTabs[removedTabId]) s.seenTabs[addedTabId] = true
    const opener = s.openerGrouped[removedTabId]
    if (opener !== undefined) s.openerGrouped[addedTabId] = opener
    delete s.seenTabs[removedTabId]
    delete s.openerGrouped[removedTabId]
  })
}

/** Sort every open tab, including tabs placed by hand. Works even when auto-sorting is off. */
async function handleSortAll(): Promise<SortAllResponse> {
  await whenSettled()
  const settings = await getSettings()
  const tabs = await browser.tabs.query({})
  // Mark first so the group changes below aren't mistaken for manual placement.
  await mutate((s) => {
    for (const tab of tabs) {
      if (tab.id !== undefined && getHostname(tab.url)) {
        s.seenTabs[tab.id] = true
        delete s.openerGrouped[tab.id]
      }
    }
  })
  return { moved: await sortTabs(tabs, settings) }
}
