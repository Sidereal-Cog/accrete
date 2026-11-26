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

export type MatchType = 'domain' | 'regex'

export interface TabGroupRule {
  id: string
  matchType: MatchType
  /** A domain (`github.com`, subdomains included) or a regex tested against the hostname. */
  pattern: string
  groupName: string
  color?: GroupColor
}

export interface ExtensionSettings {
  /** Master switch for automatic sorting. */
  enabled: boolean
  /** With no matching rule, join a group that already holds a tab from the same domain. */
  sortByDomain: boolean
  rules: TabGroupRule[]
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  sortByDomain: true,
  rules: [],
}

/** Side panel → service worker: sort every open tab now. */
export const SORT_ALL_MESSAGE = 'accrete:sortAll'

export interface SortAllResponse {
  moved: number
}

export function isGroupColor(value: unknown): value is GroupColor {
  return typeof value === 'string' && (GROUP_COLORS as readonly string[]).includes(value)
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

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
