# Changelog

All notable changes to Accrete will be documented in this file.

## [1.1.0] - 2026-12-21

### Added
- Regex rules can match on the page path as well as the site. For example, `^(www\.)?github\.com/my-org/` sends one organization's GitHub pages to their own group.
- Accrete is now open source under the MIT License. `LICENSE` and `NOTICE` are included in the extension.

### Changed
- Regex rules are now tested against the hostname and path, such as `www.github.com/org/repo`, instead of the hostname alone. The `https://`, query string and `#fragment` are still left out.
- **Check your regex rules:** a rule that ends in `$`, like `^youtu\.be$`, no longer matches, because the path now comes after the hostname. Change the `$` to `/`, for example `^youtu\.be/`.
