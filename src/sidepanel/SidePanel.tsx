import { useEffect, useState } from 'react'
import browser from 'webextension-polyfill'
import { getSettings, updateSettings } from '../shared/storage'
import type { ExtensionSettings } from '../shared/types'

interface TabGroupInfo {
  id: number
  title: string
  color: string
  tabCount: number
}

// Chrome's tabGroups API isn't in the webextension-polyfill types.
interface ChromeTabGroup {
  id: number
  title?: string
  color: string
}

interface TabGroupsApi {
  query(queryInfo: { windowId?: number }): Promise<ChromeTabGroup[]>
}

export default function SidePanel() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null)
  const [groups, setGroups] = useState<TabGroupInfo[]>([])

  useEffect(() => {
    async function loadGroups() {
      // tabGroups API is Chrome-only; stub gracefully for Firefox
      const tabGroupsApi = (browser as unknown as { tabGroups?: TabGroupsApi }).tabGroups
      if (!tabGroupsApi) return

      try {
        const allGroups: TabGroupInfo[] = []
        const windows = await browser.windows.getAll({ populate: true })
        for (const win of windows) {
          const rawGroups = await tabGroupsApi.query({ windowId: win.id })
          for (const g of rawGroups) {
            const count = win.tabs?.filter((t) => (t as unknown as Record<string, unknown>).groupId === g.id).length ?? 0
            allGroups.push({ id: g.id, title: g.title || '(unnamed)', color: g.color, tabCount: count })
          }
        }
        setGroups(allGroups)
      } catch {
        // tabGroups not available
      }
    }

    getSettings().then(setSettings)
    loadGroups()
  }, [])

  async function toggleEnabled() {
    if (!settings) return
    const updated = await updateSettings({ enabled: !settings.enabled })
    setSettings(updated)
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
        >
          <span className="toggle-knob" />
        </button>
      </header>

      <main className="sidepanel-body">
        {groups.length === 0 ? (
          <p className="sidepanel-empty">No tab groups found.</p>
        ) : (
          <ul className="group-list">
            {groups.map((g) => (
              <li key={g.id} className="group-item">
                <span className={`group-dot group-dot--${g.color}`} aria-hidden="true" />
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
    </div>
  )
}
