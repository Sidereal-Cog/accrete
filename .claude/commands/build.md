---
description: Build the extension for one or both targets
argument-hint: "[chrome|firefox|all]"
---

Build Accrete for the specified target (default: all).

```bash
TARGET="${ARGUMENTS:-all}"

if [ "$TARGET" = "chrome" ]; then
  npm run build:chrome
elif [ "$TARGET" = "firefox" ]; then
  npm run build:firefox
else
  npm run build
fi
```

After a successful build, remind the user:
- Chrome: load unpacked from `dist/chrome/`
- Firefox: load temporary add-on from `dist/firefox/manifest.json`

Report any TypeScript or Vite errors clearly.
