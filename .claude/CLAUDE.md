# Accrete — Claude Project Context

## What This Is

Accrete is a cross-browser extension (Chrome/Brave + Firefox) that automatically sorts tabs into matching tab groups across windows. When a new tab opens, it detects the domain and moves it to whichever window already has a group for that site.

**Version:** 0.0.1  
**Stack:** React 19 + TypeScript 6 + Vite 8  
**Brand:** Sidereal Cog (SC) — see `/home/brian/Development/Sidereal Cog/brand-guidelines/`

---

## Architecture

```
accrete/
├── manifest-chrome.json     # Chrome/Brave MV3 manifest
├── manifest-firefox.json    # Firefox MV2 manifest
├── sidepanel.html           # Side panel HTML entry (Chrome sidePanel / Firefox sidebar_action)
├── options.html             # Options page HTML entry
│
├── src/
│   ├── sidepanel/
│   │   ├── main.tsx         # React root for side panel
│   │   ├── SidePanel.tsx    # UI: header + toggle, group list, footer link to options
│   │   └── SidePanel.css    # SC-branded dark-background styles
│   │
│   ├── options/
│   │   ├── main.tsx         # React root for options page
│   │   ├── Options.tsx      # UI: general toggles, domain→group rules table, danger zone
│   │   └── Options.css      # SC-branded light-background styles
│   │
│   ├── background/
│   │   └── service-worker.ts  # tabs.onCreated / tabs.onUpdated stubs; Chrome sidePanel setup
│   │
│   ├── shared/
│   │   ├── types.ts         # TabGroupRule, ExtensionSettings interfaces
│   │   ├── storage.ts       # browser.storage.sync wrappers
│   │   └── styles/
│   │       └── tokens.css   # Full SC brand token system (colors, spacing, type, radii)
│   │
│   └── index.css            # Global reset; imports tokens.css
│
└── vite.config.ts           # MPA build; mode=chrome → dist/chrome, mode=firefox → dist/firefox
```

---

## Build Commands

```bash
npm run build           # TypeScript check + both targets
npm run build:chrome    # Chrome/Brave only → dist/chrome/
npm run build:firefox   # Firefox only → dist/firefox/
npm run dev             # Watch mode (Chrome)
npm run dev:firefox     # Watch mode (Firefox)
```

Output directories:
- `dist/chrome/` — load unpacked in Chrome via chrome://extensions
- `dist/firefox/` — load temporary add-on in Firefox via about:debugging

---

## Critical Conventions

### Cross-browser API usage
**Always** import `browser` from `webextension-polyfill`. Never use `chrome.*` directly.

```typescript
// CORRECT
import browser from 'webextension-polyfill'
const tabs = await browser.tabs.query({ active: true })

// WRONG
chrome.tabs.query(...)
```

### Browser-specific APIs
Chrome's `sidePanel` and tab `groupId` are not in the polyfill types. Use runtime detection + type assertions:

```typescript
const sidePanel = (browser as unknown as Record<string, unknown>).sidePanel
if (sidePanel) { /* Chrome only */ }
```

### Firefox flag
`__FIREFOX__` is injected by Vite at build time (`define: { __FIREFOX__: isFirefox }`). Use it to gate Chrome-only code paths in the service worker.

### SC Brand tokens
All colors, spacing, and typography use CSS custom properties from `src/shared/styles/tokens.css`. Never hardcode color values — reference `--sc-*` and semantic `--color-*` variables.

- Side panel: dark background (`--sc-dark-void`) by default
- Options page: light background by default, respects `prefers-color-scheme: dark`

---

## Browser Differences

| Feature | Chrome (MV3) | Firefox (MV2) |
|---|---|---|
| Sidebar | `chrome.sidePanel` API | `sidebar_action` in manifest |
| Background | Service worker (can be suspended) | Persistent background script |
| Tab groups | Full `tabGroups` API | Limited / not supported |
| Manifest | `manifest-chrome.json` | `manifest-firefox.json` |

---

## Loading for Development

**Chrome:**
1. `npm run build:chrome`
2. chrome://extensions → Enable Developer mode → Load unpacked → select `dist/chrome/`

**Firefox:**
1. `npm run build:firefox`
2. about:debugging → This Firefox → Load Temporary Add-on → select `dist/firefox/manifest.json`

---

## What's Not Implemented Yet

The tab-sorting logic is stubbed — the listeners in `src/background/service-worker.ts` fire but do nothing yet. The next implementation steps are:
1. Domain extraction from tab URL
2. Matching domain against `TabGroupRule[]` from storage
3. Finding or creating a matching `tabGroup` in the right window
4. Moving the tab into that group via `browser.tabs.move` + `tabGroups` API (Chrome only; stub for Firefox)
