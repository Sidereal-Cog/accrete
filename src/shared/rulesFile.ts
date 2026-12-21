/**
 * The rules import/export file format: serializing rules to JSON, parsing
 * and validating an imported file, and merging imported rules into existing
 * ones. Pure, so it's unit tested directly (rulesFile.test.ts). Covers rules
 * only; the on/off toggles are never exported.
 */
import { normalizeDomain, validateRegex } from './matching'
import { isGroupColor, type TabGroupRule } from './types'

/** Marks a JSON file as an Accrete rules file. */
const FORMAT = 'accrete-rules'
/**
 * File format version. Bump it when the format changes in a way older
 * versions can't read: they refuse files with a newer version.
 */
const VERSION = 1

/**
 * Result of `parseRulesFile`: the usable rules plus counts of what was
 * skipped, or a user-facing error if the file can't be imported at all.
 */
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

/** The fields that identify a rule for duplicate checks. */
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

/** True for plain objects. Unlike a bare `typeof` check, excludes null and arrays. */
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

  // Fresh id on every import, so rules from a file never collide with existing ids.
  const rule: TabGroupRule = { id: crypto.randomUUID(), matchType, pattern, groupName }
  if (isGroupColor(color)) rule.color = color
  return rule
}

/**
 * Parses and validates the text of an imported rules file. Invalid and
 * repeated entries are skipped and counted rather than failing the whole
 * file; it fails only if it isn't a rules file, is from a newer version, or
 * has no usable rules.
 */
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
