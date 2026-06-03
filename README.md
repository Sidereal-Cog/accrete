# Accrete

A cross-browser extension that automatically sorts tabs into matching tab groups across windows. When a new tab opens, Accrete detects its domain and moves it to whichever window already has a group for that site.

**Version:** 0.0.1  
**Targets:** Chrome / Brave (Manifest V3) · Firefox (Manifest V2)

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

---

## Project Structure

```
src/
  background/
    service-worker.ts   # Tab event listeners; Chrome sidePanel setup
  sidepanel/
    SidePanel.tsx       # Side panel UI (group list, enable toggle)
  options/
    Options.tsx         # Settings page (rules, general prefs)
  shared/
    types.ts            # TabGroupRule, ExtensionSettings
    storage.ts          # browser.storage.sync wrappers
    styles/
      tokens.css        # Sidereal Cog design tokens

manifest-chrome.json    # Chrome/Brave MV3
manifest-firefox.json   # Firefox MV2
```

---

## Tech Stack

- **React 19** + **TypeScript 6** + **Vite 8**
- **webextension-polyfill** — unified `browser.*` API across Chrome and Firefox
- Sidereal Cog brand design system
