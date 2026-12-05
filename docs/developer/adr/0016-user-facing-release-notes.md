# ADR 0016: User-facing release notes

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

HamBench releases (ham-radio-ui) publish with a static GitHub release body and the same string as the updater's `latest.json` `notes`: "See the assets to download this version and install." `CHANGELOG.md` is generated from commit titles and is written for developers. The first release-please release PR (#298) lists only `fix(ci)` and `fix(deps)` entries, so hiding commit types cannot produce notes a radio operator would want to read. release-please overwrites manual edits to its release PR on the next push to `main`, so notes cannot be written there.

The docs site shows downloads only, and its Pages workflow runs only on pushes to ham-radio-docs, so release-derived pages go stale. ham-radio-ui releases with [release-please](https://github.com/googleapis/release-please) since PR #286 (draft GitHub release, then CI publishes the installers). It no longer uses semantic-release or a `beta` branch. [ADR 0008](./0008-versioning-and-releases.md) still describes the earlier arrangement.

Bryan approved this record on 2026-12-05.

## Decision

**Notes start on the pull request.** Every ham-radio-ui pull request that changes something a user can see carries a short `## Release note` section: one or two plain sentences. Coder's agents draft it and Bryan edits it at merge. Chore, CI and dependency pull requests leave the section empty or write `none`.

**One file on `main`.** A collector workflow gathers those sections from pull requests merged since the last release and upserts that version's entry in [`RELEASE_NOTES.md`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/RELEASE_NOTES.md) at the ham-radio-ui repo root. The file is markdown, newest first, and easy to edit by hand. The heading shape is `## X.Y.Z (YYYY-MM-DD)`. Each note is one plain-text bullet, with an optional pull-request ref at the end (`(#123)`). `CHANGELOG.md` stays the developer log.

**Every release has an entry.** A release with no user-facing notes gets a single bullet: "No user-visible changes in this release." A CI check on the release PR, and again in the Release Tauri publish job, fails if `RELEASE_NOTES.md` has no entry for the version being released. History starts at the first release that includes this file; earlier 3.x releases are not backfilled.

**The collector runs after release-please.** It triggers after the release-please action updates or opens its release PR (and can be run by hand). It rebuilds the pending version's entry from the merged pull-request bodies, so it is idempotent across updates. release-please force-pushes its branch when the PR is updated, which would wipe a collector commit; re-running the collector after each update is the fix. Hand edits to the pending version go in the pull-request bodies. Hand edits to older entries happen on `main`.

**Published from the same file.** The Release Tauri workflow reads that version's entry from `RELEASE_NOTES.md` at the release tag and uses it as the GitHub release body and as the updater `notes` in `latest.json`. A rebuild of a tag from before this record, which has no file, falls back to the static string.

**Shown in HamBench from the bundle.** The app bundles `RELEASE_NOTES.md` at build time (offline, no new host or CSP change) and shows the full history on a What's new page built with Nuxt UI `UChangelogVersions` / `UChangelogVersion` (core `@nuxt/ui` 4.x). The header version badge, Preferences → Updates, and an app-menu item open the page. A one-time toast announces a new version after an update.

**Docs reuse the same file.** ham-radio-docs fetches `RELEASE_NOTES.md` from ham-radio-ui `main` at build time and renders a What's new page. The Pages workflow gains a daily schedule so the page, and the existing downloads page, stop going stale.

**ADR 0008.** For ham-radio-ui, release-please replaces semantic-release (PR #286) and there is no `beta` branch. ADR 0008 is amended to say so. Other repositories are unchanged.

## Options considered

**release-please `changelog-sections` only.** Rejected: internal work is typed `fix`, titles are developer sentences, and there is no place for a short operator-facing summary.

**Edit the release PR.** Rejected: release-please overwrites the edit on the next push to `main`.

**One notes file per release, written at release time.** Rejected in favour of a note on each user-facing pull request and one combined file, which is easier to edit later.

**Fetch notes in the app.** Rejected: the bundled file and the updater's `body` cover history and a pending update offline, with no new network host.

**Docs page as the source.** Rejected: separate repository and cadence; the app would depend on the docs build.

## Consequences

- Coder drafts a release note on user-facing pull requests; Bryan can edit it before merge. Internal pull requests write `none` or leave the section empty.
- Every release, including a maintenance release, has an entry in `RELEASE_NOTES.md`. A missing entry blocks the release PR and the publish job.
- The GitHub release body, `latest.json` `notes`, the bundled file and the docs page cannot disagree.
- Notes are plain text. Richer formatting needs a new decision.
- There is no backfill of releases before this record.
- A rebuild of a pre-ADR tag still publishes, with the original static body.
- release-please force-pushes will drop a collector commit on the release branch; the collector is written to be re-run and to replace that version's entry.
- ADR 0008 is amended for ham-radio-ui. ham-radio-ui `docs/releasing.md` gains a release-notes section.
