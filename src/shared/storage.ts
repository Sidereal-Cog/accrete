import browser from 'webextension-polyfill'
import type { ExtensionSettings } from './types'
import { DEFAULT_SETTINGS } from './types'

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await browser.storage.sync.get('settings')
  return (result.settings as ExtensionSettings) ?? DEFAULT_SETTINGS
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await browser.storage.sync.set({ settings })
}

export async function updateSettings(
  patch: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings()
  const updated = { ...current, ...patch }
  await saveSettings(updated)
  return updated
}
