/**
 * Pure URL and rule matching: hostname/domain extraction, the host + path
 * string regex rules are tested against, domain input cleanup, regex
 * validation and `matchRule`. No browser APIs, so it's unit tested directly
 * (matching.test.ts).
 */
import type { TabGroupRule } from './types'

/** Parses an http(s) URL that has a hostname, or returns `null` for anything else. */
function parseHttpUrl(url: string | undefined): URL | null {
  if (!url) return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  return parsed.hostname ? parsed : null
}

/** Lowercased hostname of an http(s) URL, or `null` for anything else (chrome://, about:, file:, …). */
export function getHostname(url: string | undefined): string | null {
  return parseHttpUrl(url)?.hostname.toLowerCase() ?? null
}

/**
 * The string regex rules are tested against: lowercased hostname plus path,
 * e.g. `www.github.com/org/repo`. Scheme, port, query string and fragment
 * are left out. Returns `null` for non-http(s) URLs.
 */
export function getMatchTarget(url: string | undefined): string | null {
  const parsed = parseHttpUrl(url)
  if (!parsed) return null
  // The URL parser percent-encodes the path ("/wiki/Café" → "/wiki/Caf%C3%A9").
  // Decode it so patterns can be written as the path reads in the address bar.
  // decodeURI keeps reserved escapes such as %2F encoded, so an encoded slash
  // can't pose as a path separator. It throws on malformed escapes
  // ("%E0%A4%A"); fall back to the raw path then.
  let path = parsed.pathname
  try {
    path = decodeURI(path)
  } catch {
    // Keep the encoded path.
  }
  return parsed.hostname.toLowerCase() + path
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
 * First rule (in list order) that matches the URL.
 * - `domain` rules match the domain itself and any subdomain; `www.` is ignored.
 * - `regex` rules are tested case-insensitively against hostname + path
 *   (`www.github.com/org/repo`; `www.` kept, no scheme, query or fragment).
 *   See `getMatchTarget`.
 */
export function matchRule(url: string | undefined, rules: TabGroupRule[]): TabGroupRule | null {
  const target = getMatchTarget(url)
  const hostname = getHostname(url)
  if (!target || !hostname) return null
  const domain = stripWww(hostname)

  for (const rule of rules) {
    if (rule.matchType === 'regex') {
      if (compile(rule.pattern)?.test(target)) return rule
    } else if (rule.pattern && (domain === rule.pattern || domain.endsWith(`.${rule.pattern}`))) {
      // The dot in the suffix check keeps "notgithub.com" from matching "github.com".
      return rule
    }
  }
  return null
}
