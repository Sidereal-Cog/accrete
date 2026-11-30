import { normalizeDomain, validateRegex } from './matching'
import { isGroupColor, type TabGroupRule } from './types'

const FORMAT = 'accrete-rules'
const VERSION = 1

export type ParsedRulesFile =
  | {
      ok: true
      rules: TabGroupRule[]
      /** Entries skipped because they aren't usable rules. */
      invalid: number
      /** Entries skipped because an earlier entry in the file has the same type and pattern. */
      duplicates: number
    }
  | { ok: false; error: string }

type RuleKey = Pick<TabGroupRule, 'matchType' | 'pattern'>

/** Rules are the same if they match the same thing, whatever group they point to. */
export function isSameRule(a: RuleKey, b: RuleKey): boolean {
  return a.matchType === b.matchType && a.pattern === b.pattern
}

/** Export file contents. Ids are internal, so they're left out. */
export function serializeRules(rules: TabGroupRule[]): string {
  const exported = rules.map(({ matchType, pattern, groupName, color }) => ({
    matchType,
    pattern,
    groupName,
    color,
  }))
  return `${JSON.stringify({ format: FORMAT, version: VERSION, rules: exported }, null, 2)}\n`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Holds a file entry to the same checks as the Add form. */
function parseRule(raw: unknown): TabGroupRule | null {
  if (!isRecord(raw)) return null
  const { matchType, color } = raw
  if (matchType !== 'domain' && matchType !== 'regex') return null

  const input = typeof raw.pattern === 'string' ? raw.pattern.trim() : ''
  const groupName = typeof raw.groupName === 'string' ? raw.groupName.trim() : ''
  if (!input || !groupName) return null

  const pattern = matchType === 'domain' ? normalizeDomain(input) : input
  if (!pattern || (matchType === 'regex' && validateRegex(pattern) !== null)) return null

  const rule: TabGroupRule = { id: crypto.randomUUID(), matchType, pattern, groupName }
  if (isGroupColor(color)) rule.color = color
  return rule
}

export function parseRulesFile(text: string): ParsedRulesFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: "This file isn't valid JSON." }
  }

  if (
    !isRecord(data) ||
    data.format !== FORMAT ||
    typeof data.version !== 'number' ||
    !Array.isArray(data.rules)
  ) {
    return { ok: false, error: "This isn't an Accrete rules file." }
  }
  if (data.version > VERSION) {
    return {
      ok: false,
      error: 'This file was made by a newer version of Accrete. Update the extension to import it.',
    }
  }

  const rules: TabGroupRule[] = []
  let invalid = 0
  let duplicates = 0
  for (const raw of data.rules) {
    const rule = parseRule(raw)
    if (!rule) invalid++
    else if (rules.some((r) => isSameRule(r, rule))) duplicates++
    else rules.push(rule)
  }

  if (rules.length === 0) return { ok: false, error: 'This file has no valid rules.' }
  return { ok: true, rules, invalid, duplicates }
}

/** Existing rules keep their place and win clashes; new ones are appended in file order. */
export function mergeRules(existing: TabGroupRule[], imported: TabGroupRule[]): TabGroupRule[] {
  return [...existing, ...imported.filter((rule) => !existing.some((r) => isSameRule(r, rule)))]
}
