# Accrete

A cross-browser extension that automatically sorts tabs into matching tab groups across windows. When a new tab opens, Accrete detects its domain and moves it to whichever window already has a group for that site. Rules can also send tabs to named groups.

**Version:** 1.1.0  
**Targets:** Chrome / Brave (Manifest V3) · Firefox (Manifest V2)  
Tab sorting is Chrome / Brave only for now. Firefox loads the extension, but sorting does nothing.

---

## How it works

- **One automatic sort per tab.** A tab is sorted once, when it first opens a site. Navigating it elsewhere or moving it (or its group) to another window never moves it again.
- **Rules.** In Settings, map a domain (`github.com`, subdomains included) or a regex (tested against the hostname and path, e.g. `^(www\.)?github\.com/my-org/`; the scheme, query string and `#fragment` are left out) to a group name and color. Rules are checked top to bottom and the first match wins; reorder them with the arrows. If the group doesn't exist yet, it's created in the tab's window.
- **Sort by Domain.** With no matching rule, a tab joins a group in any window that already has a tab from the same site. Turn this off in Settings to sort by rules only.
- **Manual placement.** Automatic sorting never moves a tab you've placed yourself, including a new tab you drag into a group before it loads a site.
- **Sort All Tabs.** The button in the side panel sorts every open tab right away, including tabs you placed by hand. Pinned and incognito tabs are skipped.
- **On/off switch.** The switch in the side panel header (and in Settings) pauses automatic sorting. The toolbar icon shows an **OFF** badge while it's paused. Tabs opened while paused stay where they are when you turn it back on.
- **Import / export.** In Settings, export your rules to a JSON file, or import one. Importing lets you merge the file with your rules (yours win where they clash) or replace them. The on/off switch and Sort by Domain aren't included.
- **Rule limit.** Accrete caps out at about 50 rules, because rules sync with your browser account and browsers limit a synced item to 8 KB. The exact number depends on how long your patterns and group names are. Saving past the limit shows an error and leaves your existing rules unchanged.
- **Startup pause.** When the browser starts and restores your session, Accrete waits until tab activity has been quiet for about 3 seconds (30 seconds at most). Restored tabs are never re-sorted.

---

## Getting Started

```bash
npm install
npm run build
```

Output is written to `dist/chrome/` and `dist/firefox/`.

### Loading in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** → select `dist/chrome/`

### Loading in Firefox

1. Open `about:debugging`
2. Click **This Firefox** → **Load Temporary Add-on**
3. Select `dist/firefox/manifest.json`

---

## Development

```bash
npm run dev             # Watch mode — Chrome
npm run dev:firefox     # Watch mode — Firefox
```

Vite rebuilds on save. Reload the extension in the browser to pick up changes.

---

## Build Commands

| Command | Output |
|---|---|
| `npm run build` | TypeScript check + both targets |
| `npm run build:chrome` | `dist/chrome/` only |
| `npm run build:firefox` | `dist/firefox/` only |
| `npm test` | Unit tests (Vitest) |
| `npm run package` | Build both targets and zip them to `releases/` |

---

## Project Structure

```
src/
  background/
    service-worker.ts   # Event wiring: tab listeners, Sort All message, sidePanel setup
    sorter.ts           # Moves a tab into its group (rules, then Sort by Domain)
    startup.ts          # Startup settling: no sorting until session restore goes quiet
    state.ts            # Per-session state in storage.session (seen tabs, settling)
    badge.ts            # OFF badge on the toolbar icon
  sidepanel/
    SidePanel.tsx       # Side panel UI (on/off switch, Sort All Tabs, live group list)
  options/
    Options.tsx         # Settings page (general toggles, rules editor, import/export)
  shared/
    types.ts            # TabGroupRule, ExtensionSettings, settings migration
    storage.ts          # browser.storage.sync wrappers
    matching.ts         # Domain/regex rule matching (pure, unit-tested)
    rulesFile.ts        # Rules import/export file format (pure, unit-tested)
    chromeTabGroups.ts  # Typed access to Chrome's tabGroups API and tabs.group
    styles/
      tokens.css        # Sidereal Cog design tokens

manifest-chrome.json    # Chrome/Brave MV3
manifest-firefox.json   # Firefox MV2
```

---

## Possible Future Features

- **Larger rule storage.** Raise the limit of about 50 rules, either by splitting rules across multiple synced items or by using local storage (which wouldn't sync between devices).

---

## Tech Stack

- **React 19** + **TypeScript 6** + **Vite 8**
- **webextension-polyfill** — unified `browser.*` API across Chrome and Firefox
- Sidereal Cog brand design system

---

## License

The source code is licensed under the [MIT License](LICENSE).

Sidereal Cog brand assets, including the Sidereal Cog and Accrete names, logos, and icons, are not covered by the MIT License. See [NOTICE](NOTICE).
