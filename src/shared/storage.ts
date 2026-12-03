/**
 * Wrappers for reading and writing settings. All settings live in one
 * storage.sync item, `settings`, which browsers cap at 8 KB (about 50 rules)
 * and rate-limit, so writes can fail.
 */
import browser from 'webextension-polyfill'
import type { ExtensionSettings } from './types'
import { normalizeSettings } from './types'

/** Reads settings from sync storage, normalized to the current shape (defaults filled in). */
export async function getSettings(): Promise<ExtensionSettings> {
  const result = await browser.storage.sync.get('settings')
  return normalizeSettings(result.settings)
}

/**
 * Replaces the stored settings. Throws if the browser refuses the write
 * (size quota or write-rate limit); see `describeSaveError`.
 */
export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await browser.storage.sync.set({ settings })
}

/** User-facing message for a failed `saveSettings`. */
export function describeSaveError(err: unknown): string {
  const message = err instanceof Error ? `${err.name} ${err.message}` : String(err)
  // Chrome's write-rate errors also mention "quota", so check for them first.
  if (/MAX_WRITE_OPERATIONS/i.test(message)) {
    return 'Too many changes at once. Wait a minute and try again.'
  }
  if (/quota/i.test(message)) {
    return 'Too many rules to save. Browsers limit synced settings to 8 KB.'
  }
  return "Couldn't save your changes."
}

/**
 * Reads the stored settings, applies `patch` on top, saves the result and
 * returns it. Reading first means fields changed elsewhere (e.g. on the
 * options page) aren't overwritten with stale values.
 */
export async function updateSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings()
  const updated = { ...current, ...patch }
  await saveSettings(updated)
  return updated
}
