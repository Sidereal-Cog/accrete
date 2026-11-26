import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { normalizeDomain, validateRegex } from '../shared/matching'
import { getSettings, saveSettings } from '../shared/storage'
import {
  GROUP_COLORS,
  type ExtensionSettings,
  type GroupColor,
  type MatchType,
  type TabGroupRule,
} from '../shared/types'

const PATTERN_PLACEHOLDER: Record<MatchType, string> = {
  domain: 'github.com',
  regex: '^(m\\.)?youtube\\.com$|^youtu\\.be$',
}

function ChevronIcon({ direction }: { direction: 'up' | 'down' }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === 'up' ? 'M5 12.5 10 7.5l5 5' : 'M5 7.5l5 5 5-5'} />
    </svg>
  )
}

export default function Options() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null)
  const [matchType, setMatchType] = useState<MatchType>('domain')
  const [pattern, setPattern] = useState('')
  const [groupName, setGroupName] = useState('')
  const [color, setColor] = useState<GroupColor>('blue')
  const [addError, setAddError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    getSettings().then(setSettings)
    return () => clearTimeout(savedTimer.current)
  }, [])

  async function persist(updated: ExtensionSettings) {
    setSettings(updated)
    await saveSettings(updated)
    clearTimeout(savedTimer.current)
    setSaved(true)
    savedTimer.current = setTimeout(() => setSaved(false), 1500)
  }

  function toggleEnabled() {
    if (!settings) return
    persist({ ...settings, enabled: !settings.enabled })
  }

  function toggleSortByDomain() {
    if (!settings) return
    persist({ ...settings, sortByDomain: !settings.sortByDomain })
  }

  // Live regex feedback; domain problems are reported when Add is pressed.
  const regexError =
    matchType === 'regex' && pattern.trim() ? validateRegex(pattern.trim()) : null
  const canAdd = pattern.trim() !== '' && groupName.trim() !== '' && regexError === null

  function addRule() {
    if (!settings || !canAdd) return

    let rulePattern = pattern.trim()
    if (matchType === 'domain') {
      const domain = normalizeDomain(rulePattern)
      if (!domain) {
        setAddError('Enter a domain like github.com')
        return
      }
      rulePattern = domain
    }
    if (settings.rules.some((r) => r.matchType === matchType && r.pattern === rulePattern)) {
      setAddError('This rule already exists')
      return
    }

    const rule: TabGroupRule = {
      id: crypto.randomUUID(),
      matchType,
      pattern: rulePattern,
      groupName: groupName.trim(),
      color,
    }
    persist({ ...settings, rules: [...settings.rules, rule] })
    setPattern('')
    setGroupName('')
    setAddError(null)
  }

  function removeRule(id: string) {
    if (!settings) return
    persist({ ...settings, rules: settings.rules.filter((r) => r.id !== id) })
  }

  function moveRule(index: number, delta: -1 | 1) {
    if (!settings) return
    const target = index + delta
    if (target < 0 || target >= settings.rules.length) return
    const rules = [...settings.rules]
    ;[rules[index], rules[target]] = [rules[target], rules[index]]
    persist({ ...settings, rules })
  }

  function resetAll() {
    if (!settings) return
    if (!confirm('Reset all rules? This cannot be undone.')) return
    persist({ ...settings, rules: [] })
  }

  function onAddKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') addRule()
  }

  if (!settings) return <div className="options-loading">Loading…</div>

  const fieldError = regexError ? `Invalid pattern: ${regexError}` : addError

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
              <span className="setting-description">Sort tabs into groups automatically</span>
            </div>
            <button
              className={`toggle ${settings.enabled ? 'toggle--on' : 'toggle--off'}`}
              onClick={toggleEnabled}
              aria-label={settings.enabled ? 'Disable Accrete' : 'Enable Accrete'}
              aria-pressed={settings.enabled}
            >
              <span className="toggle-knob" />
            </button>
          </label>

          <label className="setting-row">
            <div className="setting-info">
              <span className="setting-label">Sort by Domain</span>
              <span className="setting-description">
                Join a group that already has tabs from the same site, even without a rule
              </span>
            </div>
            <button
              className={`toggle ${settings.sortByDomain ? 'toggle--on' : 'toggle--off'}`}
              onClick={toggleSortByDomain}
              aria-label={settings.sortByDomain ? 'Disable Sort by Domain' : 'Enable Sort by Domain'}
              aria-pressed={settings.sortByDomain}
            >
              <span className="toggle-knob" />
            </button>
          </label>
        </section>

        {/* Group rules */}
        <section className="options-section">
          <h2 className="section-title">Group Rules</h2>
          <p className="section-description">
            Send matching tabs to a named group. Domain rules include subdomains. Regex rules are
            tested against the hostname.
          </p>

          {settings.rules.length === 0 ? (
            <p className="rules-empty">
              {settings.sortByDomain
                ? 'No rules yet. Tabs still join groups that already have the same site when Sort by Domain is on.'
                : 'No rules yet.'}
            </p>
          ) : (
            <>
              <p className="rules-hint">First matching rule wins.</p>
              <table className="rules-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Pattern</th>
                    <th>Group</th>
                    <th aria-label="Actions"></th>
                  </tr>
                </thead>
                <tbody>
                  {settings.rules.map((rule, index) => (
                    <tr key={rule.id}>
                      <td>
                        <span className={`chip chip--${rule.matchType}`}>{rule.matchType}</span>
                      </td>
                      <td className="rule-pattern">{rule.pattern}</td>
                      <td>
                        <span className="rule-group">
                          <span
                            className="rule-dot"
                            style={{ background: `var(--group-${rule.color ?? 'grey'})` }}
                            aria-hidden="true"
                          />
                          {rule.groupName}
                        </span>
                      </td>
                      <td>
                        <div className="rule-actions">
                          <button
                            className="btn-icon"
                            onClick={() => moveRule(index, -1)}
                            disabled={index === 0}
                            aria-label="Move rule up"
                          >
                            <ChevronIcon direction="up" />
                          </button>
                          <button
                            className="btn-icon"
                            onClick={() => moveRule(index, 1)}
                            disabled={index === settings.rules.length - 1}
                            aria-label="Move rule down"
                          >
                            <ChevronIcon direction="down" />
                          </button>
                          <button
                            className="btn-remove"
                            onClick={() => removeRule(rule.id)}
                            aria-label={`Remove rule for ${rule.pattern}`}
                          >
                            ×
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <div className="rule-add">
            <div className="rule-add-fields">
              <select
                className="select"
                value={matchType}
                onChange={(e) => {
                  setMatchType(e.target.value as MatchType)
                  setAddError(null)
                }}
                aria-label="Rule type"
              >
                <option value="domain">Domain</option>
                <option value="regex">Regex</option>
              </select>
              <input
                className="input input--mono"
                type="text"
                placeholder={PATTERN_PLACEHOLDER[matchType]}
                value={pattern}
                onChange={(e) => {
                  setPattern(e.target.value)
                  setAddError(null)
                }}
                onKeyDown={onAddKeyDown}
                aria-label={matchType === 'domain' ? 'Domain' : 'Regex pattern'}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={fieldError ? 'rule-add-error' : undefined}
                spellCheck={false}
              />
              <input
                className="input"
                type="text"
                placeholder="group name"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                onKeyDown={onAddKeyDown}
                aria-label="Group name"
              />
            </div>

            <div className="rule-add-footer">
              <div className="swatches" role="group" aria-label="Group color">
                {GROUP_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`swatch ${color === c ? 'swatch--selected' : ''}`}
                    style={{ background: `var(--group-${c})` }}
                    onClick={() => setColor(c)}
                    aria-label={c}
                    aria-pressed={color === c}
                  />
                ))}
              </div>
              <button className="btn-primary" onClick={addRule} disabled={!canAdd}>
                Add
              </button>
            </div>

            {fieldError && (
              <p className="field-error" id="rule-add-error" role="alert">
                {fieldError}
              </p>
            )}
          </div>
        </section>

        {/* Danger zone */}
        <section className="options-section options-section--danger">
          <h2 className="section-title section-title--danger">Danger zone</h2>
          <div className="danger-row">
            <div className="setting-info">
              <span className="setting-label">Reset all rules</span>
              <span className="setting-description">Permanently remove all group rules</span>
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
