# Accrete — Claude Project Context

## What This Is

Accrete is a cross-browser extension (Chrome/Brave + Firefox) that automatically sorts tabs into matching tab groups across windows. When a new tab opens, it detects the domain and moves it to whichever window already has a group for that site.

**Version:** 1.1.0  
**Stack:** React 19 + TypeScript 6 + Vite 8  
**Brand:** Sidereal Cog (SC) — see the `sc-brand-guidelines` skill (`cog` plugin)

---

## Architecture

```
accrete/
├── manifest-chrome.json     # Chrome/Brave MV3 manifest
├── manifest-firefox.json    # Firefox MV2 manifest
├── sidepanel.html           # Side panel HTML entry (Chrome sidePanel / Firefox sidebar_action)
├── options.html             # Options page HTML entry
├── LICENSE                  # MIT (copied into each build)
├── NOTICE                   # Brand asset exclusion (copied into each build)
├── CHANGELOG.md             # Release notes, one section per version
├── scripts/
│   └── zip-release.js       # Zips dist/ into releases/ (exact copy of the cog release template: don't edit)
│
├── src/
│   ├── sidepanel/
│   │   ├── main.tsx         # React root for side panel
│   │   ├── SidePanel.tsx    # UI: header + on/off toggle, Sort All Tabs, live group list, footer link
│   │   └── SidePanel.css    # SC-branded dark-background styles
│   │
│   ├── options/
│   │   ├── main.tsx         # React root for options page
│   │   ├── Options.tsx      # UI: Enable + Sort by Domain toggles, domain/regex rules editor, import/export, danger zone
│   │   └── Options.css      # SC-branded light-background styles
│   │
│   ├── background/
│   │   ├── service-worker.ts  # Event wiring (tabs, Sort All message), Chrome sidePanel setup
│   │   ├── sorter.ts        # sortTab / sortTabs: move a tab into its group (rules, then Sort by Domain)
│   │   ├── startup.ts       # Startup settling: no sorting until session restore goes quiet
│   │   ├── state.ts         # storage.session state: seenTabs, openerGrouped, settling
│   │   └── badge.ts         # OFF badge while auto-sorting is disabled
│   │
│   └── shared/
│       ├── types.ts         # TabGroupRule, ExtensionSettings, normalizeSettings (migration)
│       ├── storage.ts       # browser.storage.sync wrappers
│       ├── matching.ts      # Pure domain/regex matching (unit-tested in matching.test.ts)
│       ├── rulesFile.ts     # Pure rules import/export format + merge (unit-tested in rulesFile.test.ts)
│       ├── chromeTabGroups.ts # Typed access to chrome tabGroups API, tabs.group, tab.groupId
│       └── styles/
│           └── tokens.css   # Full SC brand token system (colors, spacing, type, radii)
│
└── vite.config.ts           # MPA build; mode=chrome → dist/chrome, mode=firefox → dist/firefox; emits manifest, LICENSE, NOTICE
```

---

## Build Commands

```bash
npm run build           # TypeScript check + both targets
npm run build:chrome    # Chrome/Brave only → dist/chrome/
npm run build:firefox   # Firefox only → dist/firefox/
npm run dev             # Watch mode (Chrome)
npm run dev:firefox     # Watch mode (Firefox)
npm test                # Unit tests (Vitest)
npm run package         # Build both targets, then zip them → releases/
```

Output directories:
- `dist/chrome/` — load unpacked in Chrome via chrome://extensions
- `dist/firefox/` — load temporary add-on in Firefox via about:debugging
- `releases/` — `accrete-<browser>-<version>.zip` (git-ignored)

Releases: run `/cog:prepare-release <version>`. Project release facts (permissions, reviewer notes, store status) are in `.claude/RELEASE.md`.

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
| Tab groups | Full `tabGroups` API | Recent Firefox has a `tabGroups` API, but Accrete's sorting is Chrome-only for now |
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

## Sorting Behavior (implemented)

- Each tab is auto-sorted **once**, when it first reaches an http(s) URL (`seenTabs` in `storage.session`). After that only **Sort All Tabs** moves it. Group/window moves never trigger a sort.
- Rules (`matchType: 'domain' | 'regex'`, regex tested against hostname + path, e.g. `www.github.com/org/repo`, with no scheme, query or fragment) are checked in list order; first match wins and can create its group. Otherwise, with `sortByDomain`, the tab joins a group that already holds a tab from the same domain.
- A tab grouped by hand before its first sort is marked seen. Tabs the browser puts in their opener's group (`openerGrouped`) are still sorted.
- Startup settling: whenever session state is empty (browser start, install/update/reload), nothing sorts until tab events are quiet for ~3s (30s cap); then all open tabs are marked seen.
- `settings.enabled` is the master switch for auto-sorting (OFF badge). Sort All Tabs works regardless.

## Settings Storage and Import/Export

- All settings live in one `storage.sync` item (`settings`), capped by browsers at 8 KB (about 50 rules). Saves can fail: go through `persist` in `Options.tsx`, which reverts the UI and shows `describeSaveError`.
- Export/import covers rules only, never the toggles. Files use `format: 'accrete-rules'`, `version: 1`; ids are regenerated on import. Merge keeps the existing rule when type + pattern clash.

## What's Not Implemented Yet

- Firefox tab grouping (`__FIREFOX__` gates all sorting listeners off).
- Editing a rule in place.
- Larger rule storage (splitting rules across sync items, or local storage).
