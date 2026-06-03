import { useEffect, useState } from 'react'
import { getSettings, saveSettings } from '../shared/storage'
import type { ExtensionSettings, TabGroupRule } from '../shared/types'

function generateId() {
  return Math.random().toString(36).slice(2)
}

export default function Options() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null)
  const [newDomain, setNewDomain] = useState('')
  const [newGroup, setNewGroup] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getSettings().then(setSettings)
  }, [])

  async function persist(updated: ExtensionSettings) {
    setSettings(updated)
    await saveSettings(updated)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  function toggleEnabled() {
    if (!settings) return
    persist({ ...settings, enabled: !settings.enabled })
  }

  function toggleAutoSort() {
    if (!settings) return
    persist({ ...settings, autoSortOnOpen: !settings.autoSortOnOpen })
  }

  function addRule() {
    if (!settings || !newDomain.trim() || !newGroup.trim()) return
    const rule: TabGroupRule = {
      id: generateId(),
      domain: newDomain.trim().toLowerCase(),
      groupName: newGroup.trim(),
    }
    persist({ ...settings, rules: [...settings.rules, rule] })
    setNewDomain('')
    setNewGroup('')
  }

  function removeRule(id: string) {
    if (!settings) return
    persist({ ...settings, rules: settings.rules.filter((r) => r.id !== id) })
  }

  function resetAll() {
    if (!settings) return
    if (!confirm('Reset all rules? This cannot be undone.')) return
    persist({ ...settings, rules: [] })
  }

  if (!settings) return <div className="options-loading">Loading…</div>

  return (
    <div className="options">
      <header className="options-header">
        <h1 className="options-title">Accrete</h1>
        <p className="options-subtitle">Tab group settings</p>
      </header>

      <main className="options-body">
        {/* General */}
        <section className="options-section">
          <h2 className="section-title">General</h2>

          <label className="setting-row">
            <div className="setting-info">
              <span className="setting-label">Enable Accrete</span>
              <span className="setting-description">Automatically sort tabs into groups</span>
            </div>
            <button
              className={`toggle ${settings.enabled ? 'toggle--on' : 'toggle--off'}`}
              onClick={toggleEnabled}
              aria-label={settings.enabled ? 'Disable' : 'Enable'}
            >
              <span className="toggle-knob" />
            </button>
          </label>

          <label className="setting-row">
            <div className="setting-info">
              <span className="setting-label">Sort on tab open</span>
              <span className="setting-description">Move new tabs to their group immediately</span>
            </div>
            <button
              className={`toggle ${settings.autoSortOnOpen ? 'toggle--on' : 'toggle--off'}`}
              onClick={toggleAutoSort}
              aria-label={settings.autoSortOnOpen ? 'Disable auto-sort' : 'Enable auto-sort'}
            >
              <span className="toggle-knob" />
            </button>
          </label>
        </section>

        {/* Group rules */}
        <section className="options-section">
          <h2 className="section-title">Group Rules</h2>
          <p className="section-description">
            Map domains to tab group names. Subdomains are included automatically.
          </p>

          {settings.rules.length > 0 && (
            <table className="rules-table">
              <thead>
                <tr>
                  <th>Domain</th>
                  <th>Group name</th>
                  <th aria-label="Actions"></th>
                </tr>
              </thead>
              <tbody>
                {settings.rules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="rule-domain">{rule.domain}</td>
                    <td className="rule-group">{rule.groupName}</td>
                    <td>
                      <button
                        className="btn-remove"
                        onClick={() => removeRule(rule.id)}
                        aria-label={`Remove rule for ${rule.domain}`}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="rule-add">
            <input
              className="input"
              type="text"
              placeholder="domain (e.g. github.com)"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addRule()}
            />
            <input
              className="input"
              type="text"
              placeholder="group name"
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addRule()}
            />
            <button className="btn-primary" onClick={addRule}>
              Add
            </button>
          </div>
        </section>

        {/* Danger zone */}
        <section className="options-section options-section--danger">
          <h2 className="section-title section-title--danger">Danger zone</h2>
          <div className="danger-row">
            <div className="setting-info">
              <span className="setting-label">Reset all rules</span>
              <span className="setting-description">Permanently remove all domain → group mappings</span>
            </div>
            <button className="btn-danger" onClick={resetAll}>
              Reset
            </button>
          </div>
        </section>
      </main>

      {saved && <div className="save-toast">Saved</div>}
    </div>
  )
}
