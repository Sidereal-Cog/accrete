import browser from 'webextension-polyfill'
import { getSettings } from '../shared/storage'
import { normalizeSettings } from '../shared/types'

// The badge API can't read CSS custom properties, so these mirror tokens.css.
const BADGE_BACKGROUND = '#c0c8d8' // --sc-silver
const BADGE_TEXT = '#1a1f3a' // --sc-navy

interface BadgeApi {
  setBadgeText(details: { text: string }): Promise<void>
  setBadgeBackgroundColor(details: { color: string }): Promise<void>
  setBadgeTextColor?(details: { color: string }): Promise<void> | void
}

/** `action` in Chrome MV3, `browserAction` in Firefox MV2. */
function getActionApi(): BadgeApi | undefined {
  const b = browser as unknown as { action?: BadgeApi; browserAction?: BadgeApi }
  return b.action ?? b.browserAction
}

async function updateBadge(enabled: boolean): Promise<void> {
  const action = getActionApi()
  if (!action) return
  try {
    if (!enabled) {
      await action.setBadgeBackgroundColor({ color: BADGE_BACKGROUND })
      await action.setBadgeTextColor?.({ color: BADGE_TEXT })
    }
    await action.setBadgeText({ text: enabled ? '' : 'OFF' })
  } catch (err) {
    console.error('[accrete] failed to update badge', err)
  }
}

/** Shows an OFF badge on the toolbar icon while automatic sorting is disabled. */
export function initBadge(): void {
  getSettings()
    .then((settings) => updateBadge(settings.enabled))
    .catch((err) => console.error('[accrete] failed to read settings for badge', err))

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes.settings) return
    void updateBadge(normalizeSettings(changes.settings.newValue).enabled)
  })
}
