/**
 * Unit tests for rulesFile.ts: export format round-trip, import validation
 * and error messages, and merging imported rules into existing ones.
 */
import { describe, expect, it } from 'vitest'
import { isSameRule, mergeRules, parseRulesFile, serializeRules } from './rulesFile'
import type { TabGroupRule } from './types'

/** Builds the text of a valid v1 rules file; `overrides` replaces header fields to make it invalid. */
function file(rules: unknown, overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ format: 'accrete-rules', version: 1, rules, ...overrides })
}

/** Parses `text`, failing the test if the file is rejected. Returns the success result. */
function parseOk(text: string) {
  const result = parseRulesFile(text)
  if (!result.ok) throw new Error(`expected a valid file, got: ${result.error}`)
  return result
}

/** Parses `text`, failing the test if the file is accepted. Returns the error message. */
function parseError(text: string): string {
  const result = parseRulesFile(text)
  if (result.ok) throw new Error('expected an error')
  return result.error
}

/** Strips ids so rules can be compared after import, which always assigns fresh ids. */
function withoutIds(rules: TabGroupRule[]) {
  return rules.map(({ matchType, pattern, groupName, color }) => ({
    matchType,
    pattern,
    groupName,
    color,
  }))
}

// One of each type, one rule without a color, and a non-ASCII group name to check encoding.
const RULES: TabGroupRule[] = [
  { id: 'a', matchType: 'regex', pattern: '^(m\\.)?youtube\\.com$', groupName: 'Video', color: 'red' },
  { id: 'b', matchType: 'domain', pattern: 'github.com', groupName: 'Code', color: 'blue' },
  { id: 'c', matchType: 'domain', pattern: 'a.com', groupName: 'Café ☕' },
]

describe('serializeRules', () => {
  it('round-trips rules in order, without ids', () => {
    const text = serializeRules(RULES)
    expect(text).not.toContain('"id"')

    const { rules, invalid, duplicates } = parseOk(text)
    expect(withoutIds(rules)).toEqual(withoutIds(RULES))
    expect({ invalid, duplicates }).toEqual({ invalid: 0, duplicates: 0 })
  })
})

describe('parseRulesFile', () => {
  it('rejects text that is not JSON', () => {
    expect(parseError('')).toMatch(/valid JSON/)
    expect(parseError('{nope')).toMatch(/valid JSON/)
  })

  it('rejects JSON that is not a rules file', () => {
    for (const text of [
      'null',
      '[]',
      '"accrete-rules"',
      '{"rules":[]}',
      file([], { format: 'other' }),
      file([], { version: '1' }),
      file(undefined),
      file({ 0: RULES[0] }),
    ]) {
      expect(parseError(text)).toMatch(/isn't an Accrete rules file/)
    }
  })

  it('rejects files from a newer version', () => {
    expect(parseError(file(RULES, { version: 2 }))).toMatch(/newer version/)
  })

  it('rejects files with no valid rules', () => {
    expect(parseError(file([]))).toMatch(/no valid rules/)
    expect(parseError(file([{ matchType: 'regex', pattern: '(', groupName: 'X' }]))).toMatch(
      /no valid rules/
    )
  })

  it('skips and counts invalid rules', () => {
    const { rules, invalid } = parseOk(
      file([
        null,
        'github.com',
        { pattern: 'a.com', groupName: 'No type' },
        { matchType: 'glob', pattern: 'a.com', groupName: 'Unknown type' },
        { matchType: 'domain', pattern: 'foo bar', groupName: 'Bad domain' },
        { matchType: 'regex', pattern: '(', groupName: 'Bad regex' },
        { matchType: 'domain', pattern: '  ', groupName: 'Blank pattern' },
        { matchType: 'domain', pattern: 'a.com', groupName: '  ' },
        { matchType: 'domain', pattern: 42, groupName: 'Not a string' },
        { matchType: 'domain', pattern: 'ok.com', groupName: 'OK' },
      ])
    )
    expect(rules.map((r) => r.pattern)).toEqual(['ok.com'])
    expect(invalid).toBe(9)
  })

  it('normalizes domains, trims names and drops unknown colors', () => {
    const { rules } = parseOk(
      file([
        {
          matchType: 'domain',
          pattern: 'https://www.GitHub.com/foo',
          groupName: ' Code ',
          color: 'magenta',
        },
      ])
    )
    expect(rules).toEqual([
      { id: expect.any(String), matchType: 'domain', pattern: 'github.com', groupName: 'Code' },
    ])
  })

  it('keeps the first of repeated rules, comparing normalized patterns', () => {
    const { rules, duplicates } = parseOk(
      file([
        { matchType: 'domain', pattern: 'github.com', groupName: 'First' },
        { matchType: 'domain', pattern: 'www.github.com', groupName: 'Second' },
        { matchType: 'regex', pattern: 'github.com', groupName: 'Different type' },
      ])
    )
    expect(rules.map((r) => r.groupName)).toEqual(['First', 'Different type'])
    expect(duplicates).toBe(1)
  })

  it('gives every rule a fresh id', () => {
    const { rules } = parseOk(
      file([
        { ...RULES[0], id: 'same' },
        { ...RULES[1], id: 'same' },
      ])
    )
    const ids = rules.map((r) => r.id)
    expect(new Set(ids).size).toBe(2)
    expect(ids).not.toContain('same')
  })
})

describe('mergeRules', () => {
  it('keeps existing rules on a clash and appends new ones in order', () => {
    const imported: TabGroupRule[] = [
      { id: 'x', matchType: 'domain', pattern: 'new.com', groupName: 'New' },
      { id: 'y', matchType: 'domain', pattern: 'github.com', groupName: 'Other' },
      { id: 'z', matchType: 'regex', pattern: 'new', groupName: 'New' },
    ]
    expect(mergeRules(RULES, imported)).toEqual([...RULES, imported[0], imported[2]])
  })

  it('handles empty lists', () => {
    expect(mergeRules([], RULES)).toEqual(RULES)
    expect(mergeRules(RULES, [])).toEqual(RULES)
  })
})

describe('isSameRule', () => {
  it('compares type and pattern only', () => {
    expect(isSameRule(RULES[1], { matchType: 'domain', pattern: 'github.com' })).toBe(true)
    expect(isSameRule(RULES[1], { matchType: 'regex', pattern: 'github.com' })).toBe(false)
  })
})
