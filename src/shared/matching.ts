/**
 * Pure URL and rule matching: hostname/domain extraction, domain input
 * cleanup, regex validation and `matchRule`. No browser APIs, so it's unit
 * tested directly (matching.test.ts).
 */
import type { TabGroupRule } from './types'

/** Lowercased hostname of an http(s) URL, or `null` for anything else (chrome://, about:, file:, …). */
export function getHostname(url: string | undefined): string | null {
  if (!url) return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  return parsed.hostname.toLowerCase() || null
}

/** Removes one leading `www.`, so `www.github.com` and `github.com` count as the same site. */
function stripWww(hostname: string): string {
  return hostname.startsWith('www.') ? hostname.slice(4) : hostname
}

/** Hostname of an http(s) URL with a leading `www.` removed, or `null`. */
export function extractDomain(url: string | undefined): string | null {
  const hostname = getHostname(url)
  return hostname ? stripWww(hostname) : null
}

/**
 * Turns user input for a domain rule ("https://www.GitHub.com/foo") into a
 * bare domain ("github.com"). Returns `null` if it isn't a usable domain.
 */
export function normalizeDomain(input: string): string | null {
  let value = input.trim().toLowerCase()
  if (!value) return null
  // No scheme (RFC 3986: a letter, then letters/digits/+/./-, then "://")?
  // Add one so the URL parser accepts bare input like "github.com/foo".
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(value)) value = `http://${value}`
  const hostname = getHostname(value)
  if (!hostname) return null
  // Drop a trailing dot ("github.com." is the fully qualified form of the same host).
  const domain = stripWww(hostname).replace(/\.$/, '')
  // One or more dot-separated labels of letters, digits and hyphens. Rejects
  // things a domain rule can't use, such as IPv6 literals ("[::1]").
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(domain) ? domain : null
}

/** Returns the regex engine's error message for an invalid pattern, or `null` if it compiles. */
export function validateRegex(pattern: string): string | null {
  try {
    new RegExp(pattern, 'i')
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

// Compiled rule patterns. Invalid patterns are cached as `null`, so each one
// is warned about once rather than on every tab.
const regexCache = new Map<string, RegExp | null>()

/** Compiles a rule pattern case-insensitively, or returns `null` (and warns) if it's invalid. */
function compile(pattern: string): RegExp | null {
  if (!regexCache.has(pattern)) {
    let compiled: RegExp | null = null
    try {
      compiled = new RegExp(pattern, 'i')
    } catch (err) {
      console.warn(`[accrete] skipping invalid rule pattern ${pattern}`, err)
    }
    regexCache.set(pattern, compiled)
  }
  return regexCache.get(pattern) ?? null
}

/**
 * First rule (in list order) that matches the URL's hostname.
 * - `domain` rules match the domain itself and any subdomain; `www.` is ignored.
 * - `regex` rules are tested case-insensitively against the raw hostname (`www.` kept).
 */
export function matchRule(url: string | undefined, rules: TabGroupRule[]): TabGroupRule | null {
  const hostname = getHostname(url)
  if (!hostname) return null
  const domain = stripWww(hostname)

  for (const rule of rules) {
    if (rule.matchType === 'regex') {
      if (compile(rule.pattern)?.test(hostname)) return rule
    } else if (rule.pattern && (domain === rule.pattern || domain.endsWith(`.${rule.pattern}`))) {
      // The dot in the suffix check keeps "notgithub.com" from matching "github.com".
      return rule
    }
  }
  return null
}
