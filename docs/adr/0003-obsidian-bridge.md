# ADR-0003: Obsidian bridge via the File System Access API

**Status:** Accepted · **Date:** 2026-12-06

## Context
The app should feed the Obsidian vault (daily notes), but it is a static web app with no backend and no Obsidian plugin.

## Decision
On desktop Chromium the user picks the vault folder once (handle kept in IndexedDB). After each session Lock in writes only a marked block (`<!-- lockin:start -->` … `<!-- lockin:end -->`) into `<vault>/<daily folder>/YYYY-MM-DD.md`, creating the note if needed and never touching text outside the markers. Everywhere else the same block can be downloaded as a `.md` file.

## Options considered
| | Folder picker + download (chosen) | Download only | Obsidian URI / plugin |
|---|---|---|---|
| Real connection | yes (desktop Chromium) | no | needs a plugin |
| Works on phones | download fallback | yes | partly |
| Risk to existing notes | contained by markers and tests | none | depends on plugin |

## Safety rules (tested in `tests/domain.test.js`)
- Merge is idempotent and replaces only the last marked block.
- A stray start marker without an end marker never deletes user text.
- Task names are stripped of `<!--` and `-->` so they cannot forge markers.
- The folder setting is sanitised (no `..`, no illegal characters, at most 3 segments).
- Browsers drop write permission after a restart; the app then asks the user to tap "Sync now" instead of failing silently.
