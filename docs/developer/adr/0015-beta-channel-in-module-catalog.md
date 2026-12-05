# ADR 0015: Beta channel in the module catalog

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

[ADR 0009](./0009-per-radio-modules.md) and [ADR 0010](./0010-local-beta-driver-zips.md) say there is no beta catalog. The stable catalog lists only releases whose version is strict `major.minor.patch`, and its sync skips drafts and prereleases. A tester who wants an unreleased driver today downloads a zip from a GitHub prerelease or from the author and installs it from a file. That path is labeled **Beta** but it is manual, and the update path depends on the author sending the next zip.

[ADR 0014](./0014-protocol-framing-firmware-gate.md) makes firmware-specific drivers possible, and the first one, a read-only Quansheng UV-K5 driver for stock firmware 2.01.x, needs testers. Bryan wants beta drivers selectable in HamBench like any other radio, including a way to try a beta of a radio that already has a stable driver and a way back.

Two facts in the code shape the design. `@springfield/ham-radio-registry` validates `catalog.json` strictly: `version` must be `major.minor.patch`, and it rejects the whole document otherwise, so a prerelease entry in `catalog.json` would break installs and update checks in every HamBench already deployed. The same registry drops fields it does not know, which HamBench already works around for the trust fields of [ADR 0012](./0012-community-drivers.md).

## Decision

**A beta driver is a driver whose version is `major.minor.patch-beta.<n>`.** The channel is derived from that version. There is no `channel` field in the catalog schema. `<n>` is a positive integer with no leading zero. The version appears in the zip name, the config inside the zip, the install directory, and the catalog entry, the same way [ADR 0010](./0010-local-beta-driver-zips.md) already defines it for local zips. The config `version` in git stays strict `major.minor.patch` ([ADR 0006](./0006-per-driver-config-semver.md)); `yarn pack:beta` adds the suffix when it packs.

**Beta entries live in a second document, `catalog-beta.json`,** in [radio-module-catalog](https://github.com/springfield-ham-radio/radio-module-catalog), served from GitHub Pages next to `catalog.json`. It is schema version 3 with the same entry fields and the same `tier`, `publisher` and `deprecated` rules. Every entry's `version` must be a beta version and its `downloadUrl` must name `radio-module-<id>-<version>.zip`. Ids are unique within the file. A HamBench build that does not know this ADR never fetches the file, so the stable catalog is not at risk. A radio may have an entry in both files.

**Registry.** `@springfield/ham-radio-registry` 2.3.0 adds `parseModuleCatalog(json, { channel })` with `channel` `'stable'` (default, behavior unchanged) or `'beta'`. The beta channel accepts the beta version pattern and rejects strict versions. The registry also exports `isBetaDriverVersion` and `compareDriverVersions`, the prerelease-aware order of ADR 0010 (`1.0.0-beta.1` < `1.0.0-beta.2` < `1.0.0` < `1.0.1-beta.1`). `compareSemver` stays the numeric compare for API versions.

**Listing and sync.** A new beta radio is listed by a pull request to `catalog-beta.json` that Bryan approves. The hourly sync then keeps each listed entry on the newest asset named `radio-module-<id>-<major.minor.patch>-beta.<n>.zip` that is attached to a GitHub **prerelease** of the repository in `downloadUrl`, after the same digest, single-config and id checks as stable. A beta-named asset on a normal release, or a stable-named asset on a prerelease, is ignored. The sync does not add ids. Authors publish a beta with `yarn pack:beta <id> <n>` and `gh release create beta-<id>-<version> --prerelease`. The tag is not `v*`, so semantic-release does not see it.

**Graduation.** An author graduates a beta by releasing the same `major.minor.patch` as a normal release; no version bump is needed because `1.0.0-beta.4` sorts below `1.0.0`. When `catalog.json` has the same id at a version greater than the beta entry, the sync removes the beta entry. A new radio still needs its first stable entry in `catalog.json` by pull request.

The first radio on this channel is the read-only Quansheng UV-K5 for stock firmware 2.01.x, in a new repository `radio-module-quansheng` created from [radio-module-template](https://github.com/springfield-ham-radio/radio-module-template). Its catalog `id` is `quansheng-uvk5`. The first beta is `1.0.0-beta.1` and it graduates as `1.0.0`.

**HamBench.**

- **Show beta drivers** is a Preferences → Drivers setting, off by default. Turning it on shows a one-time warning: "Beta drivers have had little testing. They can read a radio wrongly or stop partway. Back up your radio first and report problems on GitHub."
- HamBench fetches `catalog-beta.json` only when the setting is on or an installed driver is a beta. A failed beta fetch never affects the stable list.
- Beta entries for radios with no driver installed are listed in a **Beta drivers** group with the **Beta** badge, and installing one shows an **Install beta driver?** confirm. A beta from the catalog is hash-verified like any catalog install and keeps its **Official** or **Community** label.
- The beta flag on an installed driver comes from its version, not its source. Turning the setting off removes and disables nothing: installed betas stay, keep the badge and keep updating. **Switch to official** stays available.
- A stable driver never consults `catalog-beta.json`, so **Update** never moves a stable user onto a beta. A beta driver updates to the newer of its beta entry and its stable entry.
- **Switch to beta** is an explicit action on the installed row in Preferences → Drivers. It is shown when the setting is on, the installed driver is the official (or community) build of that radio, and a beta catalog entry exists that is newer than or different from the installed version. It is not offered on unverified local files (those keep **Switch to verified**). The confirm names both versions and uses the same warning tone. The install replaces the official directory with the beta; saved radios keep working because they are keyed by model id (`SavedRadio.model` is `id.model`, and `useRadio` looks up the driver the same way). Open cards for that model unload their memory after the switch; any unsaved edits on those cards are discarded. The card itself stays open. The action is blocked, with "Finish or cancel the read or write on this radio first," while a card for that model has an in-flight transfer or a menu-capture hold. The transfer is not canceled and the switch is not queued.
- **Switch to official** is the way back. It is shown on a beta row whenever a stable catalog entry exists, even when that official version sorts below the installed beta, as a deliberate downgrade. When official is newer than the beta, only **Update** is shown (graduation). When there is no stable entry, the action is hidden. The setting may be off; the action stays. The same confirm and card-unload rules apply. The existing install path already allows a lower version because each version is its own `radio-modules/<id>/<version>/` directory; listing `canUpdate` does not, so this action must not reuse the Update button.
- After a switch, updates follow the install: a radio now on the beta takes the newer of beta and official; a radio now on official never sees betas.

**Beta is not read-only.** The channel means only "less tested". A read-only driver sets `capabilities.memoryWrite` to `false` and has no `writeMemory`. A firmware-specific driver uses the firmware gate of [ADR 0014](./0014-protocol-framing-firmware-gate.md). Neither depends on the channel, and graduating does not change either.

**Related fields.** The catalog `family` and `firmware` fields planned for a later phase are optional entry fields that apply to both documents. The channel neither reads nor implies them.

**Partially supersedes** the "no beta catalog" statements in ADR 0009 and ADR 0010. Local beta zips stay as the private path.

## Options considered

**A `channel: "beta"` flag on catalog entries.** Rejected. The registry drops unknown fields, removing the flag leaves the same version so no update signal exists, a radio could not have a stable and a beta entry at once, and the flag can disagree with the zip.

**Semver 0.x for betas.** Rejected. It mixes how mature a radio is with how tested a build is, and [ADR 0006](./0006-per-driver-config-semver.md) starts a new radio at `1.0.0`.

**Beta entries inside `catalog.json`.** Rejected. Deployed registries reject the whole document, which stops installs and update checks for everyone.

**A second document with prerelease versions, channel derived from the version.** Accepted.

**Offer betas only for radios with no driver installed.** Rejected in favour of also adding **Switch to beta** and **Switch to official** on the installed row, so a tester can try a beta of a radio they already use and can go back without waiting for graduation.

## Consequences

- `ham-radio-registry` ships a minor release (2.3.0); `radio-module-catalog` gains `catalog-beta.json` and a second sync pass; HamBench gains a setting, a second fetch, beta-aware listing, and the two switch actions.
- HamBench's update compare switches to the prerelease-aware compare for every installed row. The registry's numeric `compareSemver` would order `1.0.0-beta.1` above `1.0.0`.
- Beta sync PRs auto-merge like stable ones. The human gate is the first listing of a radio.
- ADR 0009 and ADR 0010 gain a pointer to this record. [Publish a module](/developer/publishing-modules) and [Build a beta driver](/developer/beta-driver) drop "there is no beta catalog"; [Install a beta driver](/guide/beta-driver) gains the catalog path and the switch actions.
- A beta stays in `catalog-beta.json` until a stable of that id is higher or a pull request removes it. A pulled beta uses `deprecated`.
- The first listing is `quansheng-uvk5` from `radio-module-quansheng`, once that module exists and Bryan approves its catalog pull request.
