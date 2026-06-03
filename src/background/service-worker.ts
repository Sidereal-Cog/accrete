import browser from 'webextension-polyfill'
import { getSettings } from '../shared/storage'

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

browser.tabs.onCreated.addListener(async (tab) => {
  const settings = await getSettings()
  if (!settings.enabled || !settings.autoSortOnOpen) return
  if (!tab.id || !tab.url) return

  // TODO: detect domain, find matching rule, move tab to matching group
})

browser.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return
  const settings = await getSettings()
  if (!settings.enabled) return
  if (!tab.url) return

  // TODO: re-evaluate tab's group membership when URL changes
})
