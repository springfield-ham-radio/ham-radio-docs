# Architecture decision records

Decisions that change a layer, a runtime, or a public contract live here. Each record states the context, the decision, and the consequences. The user guide stays the place for operator steps.

| Record | Status | Decision |
| --- | --- | --- |
| [ADR 0001](./0001-rewrite-sniffer-in-rust.md) | Accepted | Rewrite the sniffer in Rust |
| [ADR 0002](./0002-protocol-dsl.md) | Accepted | Protocol DSL (JSON serial steps) |
| [ADR 0003](./0003-memory-map-dsl.md) | Accepted | Memory-Map DSL |
| [ADR 0004](./0004-radio-modules-json-only.md) | Accepted | Radio modules are JSON only |
| [ADR 0005](./0005-module-distribution-github-catalog.md) | Accepted | Module distribution via GitHub catalog |
| [ADR 0006](./0006-per-driver-config-semver.md) | Accepted | Per-driver config semver |
| [ADR 0007](./0007-mit-license-no-chirp-code.md) | Accepted | MIT license; no copied CHIRP code |
| [ADR 0008](./0008-versioning-and-releases.md) | Accepted | Versioning and releases |
| [ADR 0009](./0009-per-radio-modules.md) | Accepted | One installable package per radio |
| [ADR 0010](./0010-local-beta-driver-zips.md) | Accepted | Local beta driver zips |
| [ADR 0011](./0011-protocol-onerror.md) | Accepted | Protocol `onError` cleanup steps |
| [ADR 0012](./0012-community-drivers.md) | Accepted | Community drivers: catalog review, labels, DCO |
| [ADR 0013](./0013-memory-map-special-channels.md) | Proposed | Memory-map `channelBindings.specials` for trailing scan edges and Pri |
| [ADR 0014](./0014-protocol-framing-firmware-gate.md) | Accepted | Protocol framing and firmware gate |
| [ADR 0015](./0015-beta-channel-in-module-catalog.md) | Accepted | Beta channel in the module catalog |
| [ADR 0016](./0016-user-facing-release-notes.md) | Accepted | User-facing release notes |
| [ADR 0017](./0017-dcs-polarity-on-radio-tone.md) | Accepted | DCS polarity on RadioTone |

## Repository ADRs

Some decisions apply to a single repository rather than the whole ecosystem. Those records live in that repo under `docs/adr/`, not in this catalog. Each repository lists its full set in `docs/adr/README.md`.

| Repository | Example |
| --- | --- |
| [ham-radio-registry](https://github.com/springfield-ham-radio/ham-radio-registry) | [ADR 0001: Band-indexed CAT fields](https://github.com/springfield-ham-radio/ham-radio-registry/blob/v2.2.0/docs/adr/0001-band-indexed-cat-fields.md) (accepted in 2.2.0) |
| [ham-radio-ui](https://github.com/springfield-ham-radio/ham-radio-ui) | [ADR 0001: Location model](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/docs/adr/0001-location-model.md) |
