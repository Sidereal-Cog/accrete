/**
 * Options page UI: the Enable and Sort by Domain toggles, the group rules
 * editor (add, reorder, remove), rules import/export, and Reset all rules.
 * Every change is saved straight to sync storage through `persist`.
 */
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { normalizeDomain, validateRegex } from '../shared/matching'
import { isSameRule, mergeRules, parseRulesFile, serializeRules } from '../shared/rulesFile'
import { describeSaveError, getSettings, saveSettings } from '../shared/storage'
import {
  GROUP_COLORS,
  type ExtensionSettings,
  type GroupColor,
  type MatchType,
  type TabGroupRule,
} from '../shared/types'

/** Example pattern shown in the empty pattern field for each rule type. */
const PATTERN_PLACEHOLDER: Record<MatchType, string> = {
  domain: 'github.com',
  // Regex rules see hostname + path, so this matches any page under
  // github.com/my-org/, with or without www.
  regex: '^(www\\.)?github\\.com/my-org/',
}

// 1 MiB. Synced settings can't exceed 8 KB, so any real rules file is far
// smaller; this just avoids reading a huge file picked by mistake.
const MAX_IMPORT_BYTES = 1024 * 1024

/** A parsed import file waiting for the user to choose Merge, Replace or Cancel. */
interface ImportPreview {
  fileName: string
  rules: TabGroupRule[]
  /** Entries skipped as unusable. */
  invalid: number
  /** Entries skipped as repeats within the file. */
  duplicates: number
}

/** "1 rule" / "N rules". */
function countRules(count: number): string {
  return `${count} ${count === 1 ? 'rule' : 'rules'}`
}

/** Export file name stamped with today's local date, e.g. accrete-rules-2026-12-02.json. */
function exportFileName(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `accrete-rules-${now.getFullYear()}-${month}-${day}.json`
}

/**
 * Saves `text` as a JSON file through the browser's download flow, by
 * clicking a temporary link to a blob URL. This avoids needing the
 * `downloads` permission.
 */
function downloadJson(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Revoking right away can cancel the download in Firefox.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Up or down chevron for the rule reorder buttons. Decorative; the button carries the label. */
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

/** Root component of the options page. Shows "Loading…" until settings are read. */
export default function Options() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null)
  // Add-rule form fields.
  const [matchType, setMatchType] = useState<MatchType>('domain')
  const [pattern, setPattern] = useState('')
  const [groupName, setGroupName] = useState('')
  const [color, setColor] = useState<GroupColor>('blue')
  const [addError, setAddError] = useState<string | null>(null)
  // Save feedback toast, import flow, and DOM handles for the hidden file picker.
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const fileInput = useRef<HTMLInputElement>(null)
  const importButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    getSettings().then(setSettings)
    return () => clearTimeout(savedTimer.current)
  }, [])

  /**
   * Shows `updated` right away, then saves it. Returns whether the save
   * succeeded. On failure the page goes back to what's stored and shows an
   * error toast; on success a "Saved" toast flashes for 1.5 s.
   */
  async function persist(updated: ExtensionSettings): Promise<boolean> {
    const previous = settings
    setSettings(updated)
    try {
      await saveSettings(updated)
    } catch (err) {
      console.warn('[accrete] saving settings failed', err)
      setSettings(await getSettings().catch(() => previous))
      setSaveError(describeSaveError(err))
      return false
    }
    setSaveError(null)
    clearTimeout(savedTimer.current)
    setSaved(true)
    savedTimer.current = setTimeout(() => setSaved(false), 1500)
    return true
  }

  /** Flips the master auto-sort switch. */
  function toggleEnabled() {
    if (!settings) return
    persist({ ...settings, enabled: !settings.enabled })
  }

  /** Flips Sort by Domain (join same-site groups when no rule matches). */
  function toggleSortByDomain() {
    if (!settings) return
    persist({ ...settings, sortByDomain: !settings.sortByDomain })
  }

  // Live regex feedback; domain problems are reported when Add is pressed.
  const regexError =
    matchType === 'regex' && pattern.trim() ? validateRegex(pattern.trim()) : null
  const canAdd = pattern.trim() !== '' && groupName.trim() !== '' && regexError === null

  /**
   * Validates the add form and appends the rule to the end of the list.
   * Domain input is normalized first (e.g. "https://www.github.com/x" becomes
   * "github.com"). The form clears only if the save succeeds.
   */
  async function addRule() {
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
    if (settings.rules.some((r) => isSameRule(r, { matchType, pattern: rulePattern }))) {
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
    if (!(await persist({ ...settings, rules: [...settings.rules, rule] }))) return
    setPattern('')
    setGroupName('')
    setAddError(null)
  }

  /** Deletes one rule by id. */
  function removeRule(id: string) {
    if (!settings) return
    persist({ ...settings, rules: settings.rules.filter((r) => r.id !== id) })
  }

  /**
   * Swaps a rule with its neighbor (`delta` -1 = up, 1 = down). Order matters
   * because the first matching rule wins.
   */
  function moveRule(index: number, delta: -1 | 1) {
    if (!settings) return
    const target = index + delta
    if (target < 0 || target >= settings.rules.length) return
    const rules = [...settings.rules]
    // The leading `;` stops this line from being parsed as a continuation of
    // the line above (no-semicolon style + a line starting with `[`).
    ;[rules[index], rules[target]] = [rules[target], rules[index]]
    persist({ ...settings, rules })
  }

  /** Removes every rule after a confirm dialog. Toggles are kept. */
  function resetAll() {
    if (!settings) return
    if (!confirm('Reset all rules? This cannot be undone.')) return
    persist({ ...settings, rules: [] })
  }

  /** Downloads the current rules as an Accrete rules file. */
  function exportRules() {
    if (!settings) return
    downloadJson(exportFileName(), serializeRules(settings.rules))
  }

  /**
   * Reads and validates the picked file, then shows the import preview (or
   * an error). Nothing is saved until the user confirms in the preview.
   */
  async function onImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setImportPreview(null)
    setImportError(null)

    if (file.size > MAX_IMPORT_BYTES) {
      setImportError('This file is too large to be an Accrete rules file.')
    } else {
      try {
        const result = parseRulesFile(await file.text())
        if (result.ok) {
          const { rules, invalid, duplicates } = result
          setImportPreview({ fileName: file.name, rules, invalid, duplicates })
        } else {
          setImportError(result.error)
        }
      } catch (err) {
        console.warn('[accrete] reading import file failed', err)
        setImportError("Couldn't read this file.")
      }
    }
    // Lets the same file be picked again after it's been edited.
    if (fileInput.current) fileInput.current.value = ''
  }

  /**
   * Hides the import preview and returns focus to the Import button, so
   * keyboard users aren't dropped at the top of the page.
   */
  function closeImport() {
    setImportPreview(null)
    importButton.current?.focus()
  }

  /**
   * Saves the previewed rules. `merge` keeps existing rules and appends new
   * ones (existing rules win clashes); `replace` swaps the whole list.
   */
  async function confirmImport(mode: 'merge' | 'replace') {
    if (!importPreview) return
    const { rules } = importPreview
    try {
      // Re-read so a toggle changed in the side panel meanwhile isn't overwritten.
      const current = await getSettings()
      const updated = mode === 'merge' ? mergeRules(current.rules, rules) : rules
      if (await persist({ ...current, rules: updated })) closeImport()
    } catch (err) {
      console.warn('[accrete] import failed', err)
      setSaveError("Couldn't import these rules.")
    }
  }

  /** Enter in either add-form field submits the rule (there's no <form> element). */
  function onAddKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') addRule()
  }

  if (!settings) return <div className="options-loading">Loading…</div>

  // How many previewed rules a merge would actually add (the rest clash with
  // existing rules). Disables Merge when it's 0.
  const newCount = importPreview
    ? mergeRules(settings.rules, importPreview.rules).length - settings.rules.length
    : 0
  const importSummary: string[] = []
  if (importPreview) {
    const { fileName, rules, invalid, duplicates } = importPreview
    const existing = rules.length - newCount
    importSummary.push(`${countRules(rules.length)} in ${fileName}.`)
    if (existing > 0) importSummary.push(`${existing} already ${existing === 1 ? 'exists' : 'exist'}.`)
    if (invalid > 0) importSummary.push(`${invalid} invalid skipped.`)
    if (duplicates > 0) importSummary.push(`${duplicates} repeated skipped.`)
  }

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
            tested against the hostname and path, e.g. github.com/org/repo.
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

        {/* Import / export */}
        <section className="options-section">
          <h2 className="section-title">Import / Export</h2>
          <div className="action-row">
            <div className="setting-info">
              <span className="setting-label">Group rules file</span>
              <span className="setting-description">
                Back up your rules, share them, or move them to another browser
              </span>
            </div>
            <div className="action-buttons">
              <button
                ref={importButton}
                className="btn-secondary"
                onClick={() => fileInput.current?.click()}
              >
                Import
              </button>
              <button
                className="btn-secondary"
                onClick={exportRules}
                disabled={settings.rules.length === 0}
              >
                Export
              </button>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              onChange={onImportFile}
              aria-label="Rules file"
              hidden
            />
          </div>

          {importError && (
            <p className="field-error import-error" role="alert">
              {importError}
            </p>
          )}

          {importPreview && (
            <div className="import-preview" role="group" aria-labelledby="import-summary">
              <p className="import-summary" id="import-summary">
                {importSummary.join(' ')}
              </p>
              {settings.rules.length > 0 && (
                <p className="setting-description import-hint">
                  Merge keeps your rules and adds new ones. Replace removes your current rules
                  first.
                </p>
              )}
              <div className="action-buttons">
                {settings.rules.length > 0 ? (
                  <>
                    <button
                      className="btn-primary"
                      onClick={() => confirmImport('merge')}
                      disabled={newCount === 0}
                    >
                      Merge
                    </button>
                    <button className="btn-danger" onClick={() => confirmImport('replace')}>
                      Replace
                    </button>
                  </>
                ) : (
                  <button className="btn-primary" onClick={() => confirmImport('merge')}>
                    Import
                  </button>
                )}
                <button
                  className="btn-secondary"
                  onClick={closeImport}
                  aria-describedby="import-summary"
                  autoFocus
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Danger zone */}
        <section className="options-section options-section--danger">
          <h2 className="section-title section-title--danger">Danger zone</h2>
          <div className="action-row">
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

      {saveError ? (
        <div className="save-toast save-toast--error" role="alert">
          {saveError}
        </div>
      ) : (
        saved && <div className="save-toast">Saved</div>
      )}
    </div>
  )
}
