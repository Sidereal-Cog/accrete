/**
 * Shared data types for settings and rules, the side panel ↔ worker message,
 * and `normalizeSettings`, which turns whatever is in storage (including
 * settings saved by older versions) into the current shape.
 */

/** Chrome's fixed tab group palette (the values `chrome.tabGroups.Color` accepts). */
export const GROUP_COLORS = [
  'grey',
  'blue',
  'red',
  'yellow',
  'green',
  'pink',
  'purple',
  'cyan',
  'orange',
] as const

export type GroupColor = (typeof GROUP_COLORS)[number]

/** How a rule's pattern is matched: as a domain, or as a regex over hostname + path. */
export type MatchType = 'domain' | 'regex'

/** A user rule: tabs matching `pattern` go to the group titled `groupName`. */
export interface TabGroupRule {
  /** Internal id for React keys and removal. Never exported. */
  id: string
  matchType: MatchType
  /**
   * A domain (`github.com`, subdomains included) or a regex tested against
   * hostname + path (`www.github.com/org/repo`).
   */
  pattern: string
  /** Title of the target group. Groups are found by title, in any window. */
  groupName: string
  /** Applied only when Accrete creates the group; existing groups keep their color. */
  color?: GroupColor
}

/** Everything stored in the `settings` item of storage.sync. */
export interface ExtensionSettings {
  /** Master switch for automatic sorting. */
  enabled: boolean
  /** With no matching rule, join a group that already holds a tab from the same domain. */
  sortByDomain: boolean
  /** Checked in list order; the first match wins. */
  rules: TabGroupRule[]
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  sortByDomain: true,
  rules: [],
}

/** Side panel → service worker: sort every open tab now. */
export const SORT_ALL_MESSAGE = 'accrete:sortAll'

/** Service worker → side panel reply to `SORT_ALL_MESSAGE`. */
export interface SortAllResponse {
  /** How many tabs changed group. */
  moved: number
}

/** Type guard: true if `value` is one of Chrome's tab group colors. */
export function isGroupColor(value: unknown): value is GroupColor {
  return typeof value === 'string' && (GROUP_COLORS as readonly string[]).includes(value)
}

/** Treats any non-object (null, strings, undefined…) as an empty record, so field reads are safe. */
function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

/**
 * Coerces one stored rule into a `TabGroupRule`, or `null` if it has no
 * pattern or group name. Missing ids are generated; unknown colors are dropped.
 */
function normalizeRule(raw: unknown): TabGroupRule | null {
  const r = asRecord(raw)
  // Rules saved before regex support stored the domain under `domain`.
  const pattern =
    typeof r.pattern === 'string' ? r.pattern : typeof r.domain === 'string' ? r.domain : ''
  const groupName = typeof r.groupName === 'string' ? r.groupName : ''
  if (!pattern || !groupName) return null

  const rule: TabGroupRule = {
    id: typeof r.id === 'string' && r.id ? r.id : crypto.randomUUID(),
    matchType: r.matchType === 'regex' ? 'regex' : 'domain',
    pattern,
    groupName,
  }
  if (isGroupColor(r.color)) rule.color = r.color
  return rule
}

/**
 * Coerces whatever is in storage into the current settings shape: fills in
 * defaults for missing fields, migrates old rules, and drops retired fields
 * such as `autoSortOnOpen`.
 */
export function normalizeSettings(raw: unknown): ExtensionSettings {
  const r = asRecord(raw)
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : DEFAULT_SETTINGS.enabled,
    sortByDomain:
      typeof r.sortByDomain === 'boolean' ? r.sortByDomain : DEFAULT_SETTINGS.sortByDomain,
    rules: Array.isArray(r.rules)
      ? r.rules.map(normalizeRule).filter((rule): rule is TabGroupRule => rule !== null)
      : [],
  }
}
