# Releasing Accrete

To prepare a release, run `/cog:prepare-release <version>` from the [Sidereal Cog plugin marketplace](https://github.com/Sidereal-Cog/sc-claude-plugins). This file holds the facts specific to Accrete.

## Project

- **Stable branch**: `main`
- **Packages**: `releases/accrete-chrome-<version>.zip` and `releases/accrete-firefox-<version>.zip`
- **Stores**: Chrome Web Store only for now. Tab sorting doesn't work in Firefox yet, so Accrete isn't submitted to AMO. The Firefox zip is still built but isn't uploaded.

## Store Listing

- **Name**: Accrete
- **Summary**: Automatically sorts tabs into matching tab groups across windows.
- **License**: MIT (brand assets excluded, see `NOTICE`)
- **AMO slug**: not yet submitted
- **AMO categories**: not yet submitted
- **Firefox add-on ID**: `accrete@siderealcog.com`. Never change it after the first AMO submission.

## Permission Justifications

- `tabs`: reads each tab's URL to match it against the user's rules and same-site groups, and moves tabs between windows into their group.
- `tabGroups`: finds groups by title, creates a group when a rule's group doesn't exist yet, and sets its title and color. The side panel lists the open groups.
- `storage`: `storage.sync` keeps the user's settings and rules in step across their browsers. `storage.session` remembers which tabs have already been sorted in this session.
- `sidePanel` (Chrome only): shows the Accrete side panel (on/off switch, Sort All Tabs, group list) when the toolbar icon is clicked.

## Data and Privacy

Accrete collects no data and makes no network requests. Settings and rules live in `storage.sync`, which the browser syncs through the user's own browser account. Per-session tab state lives in `storage.session` and is cleared when the browser closes. The Firefox manifest declares `data_collection_permissions: { "required": ["none"] }`.

## Reviewer Notes

Accrete sorts tabs into tab groups. When a tab first opens a site, it joins a group that already holds a tab from the same site, in any window, or the group named by the first matching user rule. Each tab is sorted automatically only once.

To test:
1. Open a few tabs from one site and group them.
2. Open a new tab on the same site, from any window. It moves into that group.
3. In Settings, add a rule (for example domain `github.com` → group "Code") and open a matching page. The group is created if it doesn't exist.
4. The side panel's switch pauses sorting (the toolbar shows an OFF badge), and Sort All Tabs sorts every open tab.

## Build From Source

Built with Vite and TypeScript on Windows 11, Node 24.22.3, npm 11.19.1.

1. `npm ci`
2. `npm run build`
3. Output is in `dist/chrome/` and `dist/firefox/`

## Extra Release Checks

- [ ] Chrome: auto-sorting, rules (domain and regex), Sort All Tabs, the OFF badge, and rules import/export all work.
- [ ] Firefox: the add-on loads and the sidebar opens. Sorting is intentionally inactive there.
- [ ] The changelog calls out any change to how existing rules match.
