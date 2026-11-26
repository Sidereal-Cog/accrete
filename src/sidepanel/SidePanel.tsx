import { useCallback, useEffect, useRef, useState } from 'react'
import browser from 'webextension-polyfill'
import type { Storage, Tabs } from 'webextension-polyfill'
import { getGroupId, getTabGroups } from '../shared/chromeTabGroups'
import { getSettings, updateSettings } from '../shared/storage'
import {
  normalizeSettings,
  SORT_ALL_MESSAGE,
  type ExtensionSettings,
  type GroupColor,
  type SortAllResponse,
} from '../shared/types'

interface TabGroupInfo {
  id: number
  title: string
  color: GroupColor
  tabCount: number
}

// tabGroups API is Chrome-only; Firefox gets an empty list and no Sort All button.
const tabGroupsApi = getTabGroups()

const REFRESH_DEBOUNCE_MS = 150
const TOAST_MS = 2500

function sortResultMessage(moved: number): string {
  if (moved === 0) return 'All tabs already sorted'
  return moved === 1 ? 'Moved 1 tab' : `Moved ${moved} tabs`
}

export default function SidePanel() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null)
  const [groups, setGroups] = useState<TabGroupInfo[]>([])
  const [sorting, setSorting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const loadGroups = useCallback(async () => {
    if (!tabGroupsApi) return
    try {
      const allGroups: TabGroupInfo[] = []
      const windows = await browser.windows.getAll({ populate: true })
      for (const win of windows) {
        const rawGroups = await tabGroupsApi.query({ windowId: win.id })
        for (const g of rawGroups) {
          const count = win.tabs?.filter((t) => getGroupId(t) === g.id).length ?? 0
          allGroups.push({ id: g.id, title: g.title || '(unnamed)', color: g.color, tabCount: count })
        }
      }
      setGroups(allGroups)
    } catch {
      // tabGroups not available
    }
  }, [])

  // Initial load, then keep the group list and settings live.
  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => void loadGroups(), REFRESH_DEBOUNCE_MS)
    }
    const onTabUpdated = (
      _tabId: number,
      changeInfo: Tabs.OnUpdatedChangeInfoType
    ) => {
      if ('groupId' in changeInfo) scheduleRefresh()
    }
    const onStorageChanged = (changes: Record<string, Storage.StorageChange>, area: string) => {
      if (area === 'sync' && changes.settings) {
        setSettings(normalizeSettings(changes.settings.newValue))
      }
    }

    void getSettings().then(setSettings)
    scheduleRefresh()

    tabGroupsApi?.onCreated.addListener(scheduleRefresh)
    tabGroupsApi?.onUpdated.addListener(scheduleRefresh)
    tabGroupsApi?.onRemoved.addListener(scheduleRefresh)
    browser.tabs.onCreated.addListener(scheduleRefresh)
    browser.tabs.onRemoved.addListener(scheduleRefresh)
    browser.tabs.onAttached.addListener(scheduleRefresh)
    browser.tabs.onDetached.addListener(scheduleRefresh)
    browser.tabs.onUpdated.addListener(onTabUpdated)
    browser.storage.onChanged.addListener(onStorageChanged)

    return () => {
      clearTimeout(refreshTimer)
      tabGroupsApi?.onCreated.removeListener(scheduleRefresh)
      tabGroupsApi?.onUpdated.removeListener(scheduleRefresh)
      tabGroupsApi?.onRemoved.removeListener(scheduleRefresh)
      browser.tabs.onCreated.removeListener(scheduleRefresh)
      browser.tabs.onRemoved.removeListener(scheduleRefresh)
      browser.tabs.onAttached.removeListener(scheduleRefresh)
      browser.tabs.onDetached.removeListener(scheduleRefresh)
      browser.tabs.onUpdated.removeListener(onTabUpdated)
      browser.storage.onChanged.removeListener(onStorageChanged)
    }
  }, [loadGroups])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  function showToast(message: string) {
    clearTimeout(toastTimer.current)
    setToast(message)
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS)
  }

  async function toggleEnabled() {
    if (!settings) return
    const updated = await updateSettings({ enabled: !settings.enabled })
    setSettings(updated)
  }

  async function sortAll() {
    setSorting(true)
    try {
      const result = (await browser.runtime.sendMessage(SORT_ALL_MESSAGE)) as SortAllResponse
      showToast(sortResultMessage(result.moved))
    } catch (err) {
      console.error('[accrete] Sort All Tabs failed', err)
      showToast("Couldn't sort tabs")
    } finally {
      setSorting(false)
    }
  }

  function openOptions() {
    browser.runtime.openOptionsPage()
  }

  return (
    <div className="sidepanel">
      <header className="sidepanel-header">
        <span className="sidepanel-wordmark">Accrete</span>
        <button
          className={`toggle ${settings?.enabled ? 'toggle--on' : 'toggle--off'}`}
          onClick={toggleEnabled}
          aria-label={settings?.enabled ? 'Disable Accrete' : 'Enable Accrete'}
          aria-pressed={settings?.enabled ?? false}
        >
          <span className="toggle-knob" />
        </button>
      </header>

      <main className="sidepanel-body">
        {tabGroupsApi && (
          <div className="sidepanel-actions">
            <button className="btn-secondary" onClick={sortAll} disabled={sorting}>
              {sorting ? 'Sorting…' : 'Sort All Tabs'}
            </button>
          </div>
        )}

        {groups.length === 0 ? (
          <p className="sidepanel-empty">No tab groups yet.</p>
        ) : (
          <ul className="group-list">
            {groups.map((g) => (
              <li key={g.id} className="group-item">
                <span
                  className="group-dot"
                  style={{ background: `var(--group-${g.color})` }}
                  aria-hidden="true"
                />
                <span className="group-name">{g.title}</span>
                <span className="group-count">{g.tabCount}</span>
              </li>
            ))}
          </ul>
        )}
      </main>

      <footer className="sidepanel-footer">
        <button className="settings-link" onClick={openOptions}>
          Settings
        </button>
      </footer>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
