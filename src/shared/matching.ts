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
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(value)) value = `http://${value}`
  const hostname = getHostname(value)
  if (!hostname) return null
  const domain = stripWww(hostname).replace(/\.$/, '')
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

const regexCache = new Map<string, RegExp | null>()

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
      return rule
    }
  }
  return null
}
