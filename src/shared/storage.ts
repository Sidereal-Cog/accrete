import browser from 'webextension-polyfill'
import type { ExtensionSettings } from './types'
import { normalizeSettings } from './types'

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await browser.storage.sync.get('settings')
  return normalizeSettings(result.settings)
}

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

export async function updateSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings()
  const updated = { ...current, ...patch }
  await saveSettings(updated)
  return updated
}
