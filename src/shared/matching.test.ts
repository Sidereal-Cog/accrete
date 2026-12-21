/**
 * Unit tests for matching.ts (hostname/domain handling, the regex match
 * target, regex validation, rule matching) and for `normalizeSettings`
 * migration in types.ts.
 */
import { describe, expect, it } from 'vitest'
import {
  extractDomain,
  getHostname,
  getMatchTarget,
  matchRule,
  normalizeDomain,
  validateRegex,
} from './matching'
import { DEFAULT_SETTINGS, normalizeSettings, type TabGroupRule } from './types'

/** Builds a rule with no color. The group name defaults to the id, which keeps assertions short. */
function rule(
  id: string,
  matchType: TabGroupRule['matchType'],
  pattern: string,
  groupName = id
): TabGroupRule {
  return { id, matchType, pattern, groupName }
}

describe('getHostname / extractDomain', () => {
  it('returns the lowercased hostname for http(s) URLs', () => {
    expect(getHostname('https://WWW.GitHub.com/foo?bar')).toBe('www.github.com')
    expect(extractDomain('https://WWW.GitHub.com/foo?bar')).toBe('github.com')
    expect(extractDomain('http://docs.github.com')).toBe('docs.github.com')
  })

  it('returns null for non-http URLs and garbage', () => {
    for (const url of [
      'chrome://extensions',
      'chrome://newtab/',
      'about:blank',
      'file:///C:/tmp/a.html',
      'chrome-extension://abc/options.html',
      'not a url',
      '',
      undefined,
    ]) {
      expect(extractDomain(url)).toBeNull()
      expect(getMatchTarget(url)).toBeNull()
    }
  })
})

describe('getMatchTarget', () => {
  it('returns the lowercased hostname plus path, without scheme, port, query or fragment', () => {
    expect(getMatchTarget('https://WWW.GitHub.com:8443/Org/Repo?tab=1#top')).toBe(
      'www.github.com/Org/Repo'
    )
    expect(getMatchTarget('http://github.com')).toBe('github.com/')
  })

  it('percent-decodes the path but keeps encoded slashes', () => {
    expect(getMatchTarget('https://en.wikipedia.org/wiki/Caf%C3%A9')).toBe(
      'en.wikipedia.org/wiki/Café'
    )
    expect(getMatchTarget('https://example.com/a%2Fb')).toBe('example.com/a%2Fb')
  })

  it('falls back to the raw path when it has a malformed escape', () => {
    expect(getMatchTarget('https://example.com/%E0%A4%A')).toBe('example.com/%E0%A4%A')
  })
})

describe('normalizeDomain', () => {
  it('strips scheme, path, port and www', () => {
    expect(normalizeDomain('https://www.GitHub.com/foo')).toBe('github.com')
    expect(normalizeDomain('  github.com  ')).toBe('github.com')
    expect(normalizeDomain('docs.github.com/path')).toBe('docs.github.com')
    expect(normalizeDomain('localhost:3000')).toBe('localhost')
  })

  it('rejects empty and invalid input', () => {
    expect(normalizeDomain('')).toBeNull()
    expect(normalizeDomain('   ')).toBeNull()
    expect(normalizeDomain('chrome://extensions')).toBeNull()
    expect(normalizeDomain('foo bar')).toBeNull()
  })
})

describe('validateRegex', () => {
  it('accepts valid patterns', () => {
    expect(validateRegex('^(m\\.)?youtube\\.com$|^youtu\\.be$')).toBeNull()
  })

  it('returns the engine message for invalid patterns', () => {
    expect(validateRegex('(unclosed')).toEqual(expect.any(String))
  })
})

describe('matchRule', () => {
  it('matches domain rules on the domain and its subdomains, ignoring www', () => {
    const rules = [rule('code', 'domain', 'github.com')]
    expect(matchRule('https://github.com/x', rules)?.id).toBe('code')
    expect(matchRule('https://www.github.com/x', rules)?.id).toBe('code')
    expect(matchRule('https://docs.github.com/x', rules)?.id).toBe('code')
    expect(matchRule('https://notgithub.com/x', rules)).toBeNull()
    expect(matchRule('https://github.com.evil.io/x', rules)).toBeNull()
  })

  it('tests regex rules case-insensitively against hostname + path', () => {
    const rules = [rule('org', 'regex', '^github\\.com/my-org/')]
    expect(matchRule('https://github.com/my-org/repo', rules)?.id).toBe('org')
    expect(matchRule('https://GITHUB.com/My-Org/repo', rules)?.id).toBe('org')
    expect(matchRule('https://github.com/other-org/repo', rules)).toBeNull()
    // www. is kept in the hostname, so this anchored pattern doesn't match it.
    expect(matchRule('https://www.github.com/my-org/repo', rules)).toBeNull()
  })

  it('leaves scheme, query and fragment out of regex matching', () => {
    expect(matchRule('https://github.com/', [rule('s', 'regex', '^https')])).toBeNull()
    expect(matchRule('https://youtube.com/watch?v=1', [rule('q', 'regex', 'v=1')])).toBeNull()
    expect(matchRule('https://github.com/x#top', [rule('f', 'regex', 'top')])).toBeNull()
    // The root path is "/", so a host-only pattern must allow for it.
    expect(matchRule('https://github.com', [rule('root', 'regex', '^github\\.com/$')])?.id).toBe(
      'root'
    )
  })

  it('skips invalid regex rules instead of throwing', () => {
    const rules = [rule('bad', 'regex', '(unclosed'), rule('code', 'domain', 'github.com')]
    expect(matchRule('https://github.com', rules)?.id).toBe('code')
  })

  it('returns the first matching rule in list order across mixed types', () => {
    const music = rule('music', 'domain', 'youtube.com')
    const yt = rule('yt', 'regex', 'youtube\\.com/')
    expect(matchRule('https://youtube.com', [music, yt])?.id).toBe('music')
    expect(matchRule('https://youtube.com', [yt, music])?.id).toBe('yt')
  })

  it('never matches non-http URLs', () => {
    expect(matchRule('chrome://extensions', [rule('any', 'regex', '.*')])).toBeNull()
  })
})

describe('normalizeSettings', () => {
  it('returns defaults for missing or malformed settings', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings('nope')).toEqual(DEFAULT_SETTINGS)
  })

  it('migrates old {domain} rules and drops autoSortOnOpen', () => {
    const migrated = normalizeSettings({
      enabled: false,
      autoSortOnOpen: true,
      rules: [{ id: 'a', domain: 'github.com', groupName: 'Code', color: 'blue' }],
    })
    expect(migrated).toEqual({
      enabled: false,
      sortByDomain: true,
      rules: [{ id: 'a', matchType: 'domain', pattern: 'github.com', groupName: 'Code', color: 'blue' }],
    })
    expect(migrated).not.toHaveProperty('autoSortOnOpen')
  })

  it('drops incomplete rules and unknown colors', () => {
    const { rules } = normalizeSettings({
      rules: [
        { id: 'a', matchType: 'regex', pattern: 'x', groupName: 'X', color: 'magenta' },
        { id: 'b', matchType: 'domain', pattern: '', groupName: 'Empty' },
        { id: 'c', matchType: 'domain', pattern: 'y.com' },
      ],
    })
    expect(rules).toEqual([{ id: 'a', matchType: 'regex', pattern: 'x', groupName: 'X' }])
  })
})
