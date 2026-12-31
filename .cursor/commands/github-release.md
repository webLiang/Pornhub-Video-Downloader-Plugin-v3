---
name: /github-release
id: github-release
category: Release
description: Build CRX/ZIP, commit, tag, push, and create GitHub Release (webLiang/Pornhub-Video-Downloader-Plugin-v3)
---

Publish a GitHub Release: https://github.com/webLiang/Pornhub-Video-Downloader-Plugin-v3/releases

**Script**: `scripts/github-release.mjs`  
**One-shot command**: `pnpm release:github:full` (= build → notes → commit → tag → atomic push → gh release)
**Notes only**: `pnpm release:github:notes` (= regenerate notes, no build/commit/tag)  
**Version**: root `package.json` `version` (must be bumped; `v<version>` must not already exist on GitHub)

---

## Pre-flight checks

1. Bump `package.json` version above the latest tag (`git tag -l 'v*' --sort=-v:refname | head -1`).
2. GitHub CLI installed and authenticated: `gh auth status`  
   - Install (macOS): `brew install gh` then `gh auth login`
3. On the branch you intend to push (usually `main` / `master`).
4. **Before generating notes**, inspect what users will actually see:
   - `git diff --stat <prev-tag>` (working tree + commits; uncommitted popup/locale work counts)
   - New or changed keys in `public/_locales/en/messages.json`
   - Popup / task-card files under `src/pages/popup/`

If the diff includes new buttons, settings, empty states, or queue actions, extend the theme maps in `scripts/github-release.mjs` **before** dry-run (see **Theme maps**). Do not publish a notes body that only says “Bug fixes and performance improvements.”

---

## Modes

### A. Full release (recommended)

User invokes:

```
/github-release full
```

Agent runs immediately (no dry-run gate unless the user asks for preview first):

```bash
pnpm release:github:full
```

Equivalent to:

```bash
node scripts/github-release.mjs --full
```

**Pipeline (automatic, in order):**

1. `pnpm build:crx`
2. Generate `releases/RELEASE_NOTES_v<version>.md` from:
   - git log since previous tag
   - locale key diffs (working tree vs previous tag)
   - key prefixes + changed file paths (so uncommitted UI still appears)
3. `git add -A && git commit -m "chore: release v<version>"` (skip if tree already clean)
4. Create annotated tag `v<version>`
5. Push the current branch and annotated tag together using `git push --atomic`.
6. Run `gh release create --verify-tag` with the CRX, ZIP and release notes.

Requires `gh` CLI, `git_write`, and network permissions.

If `git log` since the previous tag is only `docs:` / `chore: release`, still expect **Release highlights** from locale keys and popup file paths. If highlights are generic, stop and add theme maps, then re-run `pnpm release:github:notes` (or dry-run) before `--full`.

### B. Dry run only (preview)

```
/github-release dry-run
```

```bash
pnpm release:github:dry
```

Builds artifacts and prints release notes. **No** commit, tag, release, or push.

Show the notes summary to the user. If they confirm, run mode A (`/github-release full`).

### C. Notes only (no rebuild)

```
pnpm release:github:notes
```

Same as dry-run with `--skip-build`. Use after editing theme maps, or to refresh notes for an **already published** tag (then `gh release edit`, do not bump version).

---

## Release notes format

Auto-generated notes in `releases/RELEASE_NOTES_v<version>.md` follow this structure:

### Changes (detailed)

- Commit subjects since the previous tag (short hash; body indented)
- Release chore commits (`chore: release v…`) are excluded from the commit list
- **Shipped file groups** vs previous tag (Popup UI, locales, download queue, site extractors, docs), including uncommitted files

### Release highlights (multilingual)

User-facing summaries in **English**, **简体中文**, **Español**, **العربية**, and **हिन्दी**.

These describe **what changed for users** (new buttons, settings, empty states), not raw i18n key diffs. Detection order:

1. Changed `public/_locales` keys → `KEY_TO_THEME` then `KEY_PREFIX_TO_THEME`
2. Changed source paths → `FILE_THEME_RULES` (popup / task card / settings storage)
3. Commit subject/body → `COMMIT_THEME_RULES`
4. Matched ids → `THEME_HIGHLIGHTS` in every locale

**Not included:** `### i18n / Locales` technical key lists (Added/Updated/Removed message keys).

### Install

Link to GitHub Releases and `.crx` / `.zip` download instructions.

---

## Theme maps

File: `scripts/github-release.mjs`

When adding major UI (new button, settings row, empty state, task-card action):

1. Add a theme on `THEME_HIGHLIGHTS` with all five locales (name the **control**, not the key).
2. Map new `messages.json` keys in `KEY_TO_THEME`.
3. Add a `KEY_PREFIX_TO_THEME` prefix if a family of keys was added (`taskAction*`, `downloadTolerance*`).
4. Add `FILE_THEME_RULES` if a new popup file should trigger the theme even before keys exist.
5. Add `COMMIT_THEME_RULES` only with **narrow** regexes (do not use `/toast/` or `/history/` alone).

Do **not** map a site extractor path to an “added site X” theme. A later HLS tweak would wrongly claim the site is new.

---

## Optional flags (script)

| Flag | Description |
|------|-------------|
| `--full` | `--publish --commit --push` |
| `--commit` | Commit before tagging |
| `--push` | Push branch + tag before `gh release create` |
| `--body-file <path>` | Full release body (skip auto-generation) |
| `--notes-file <path>` | Append to auto-generated notes |
| `--commit-message <msg>` | Custom commit message |
| `--title "v1.2.0"` | Override GitHub release title |
| `--asset <path>` | Extra attachment (repeatable) |
| `--skip-build` | Skip `build:crx` |

Examples:

```bash
node scripts/github-release.mjs --full --commit-message "chore: release v1.2.0"
node scripts/github-release.mjs --publish --commit --push --notes-file ./docs/extra.md
pnpm release:github:notes
gh release edit v1.6.2 --notes-file releases/RELEASE_NOTES_v1.6.2.md
```

---

## Agent behavior

| User says | Agent runs |
|-----------|------------|
| `/github-release full` | Check theme maps if popup/locales changed, then `pnpm release:github:full` (warn if version ≤ latest tag) |
| `/github-release` | Dry run first → **reject generic-only highlights** when UI/locale keys changed → show notes → wait for **confirm release** → `--full` on confirm |
| `/github-release dry-run` | `pnpm release:github:dry` only |
| Improve notes on an existing tag | Update theme maps → `pnpm release:github:notes` → `gh release edit vX.Y.Z --notes-file releases/RELEASE_NOTES_vX.Y.Z.md` |

Generic-only means every locale bullet is the fallback (“Bug fixes and performance improvements” / “问题修复与性能优化”). That is a mapping bug, not an acceptable notes body for a popup/UI release.

After a successful full release, report:

- Version and tag
- GitHub Release URL
- Commit message used
- Whether highlights named concrete UI (settings, buttons, empty state) or only the generic line

---

## Do not

- **Do not** republish an existing GitHub Release for the same tag without bumping version. Editing notes in place with `gh release edit` is allowed.
- **Do not** use `--full` if `package.json` version was not bumped.
- **Do not** ship notes that hide a popup redesign behind the generic fallback.
- If publication fails, compare the remote tag commit with HEAD and inspect the release and assets. Resume missing steps only. Keep existing tags intact.
