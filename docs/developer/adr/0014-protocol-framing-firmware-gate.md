# ADR 0014: Protocol framing and firmware gate

- **Status:** Accepted
- **Date:** 2026-12-05

**Later decision.** ham-radio-driver 3.11.0 went to variable-length exchange replies instead. Footer-delimited serial framing moves to a later minor release. Unframed variable-length handshake replies are covered by the [ADR 0002 amendment](./0002-protocol-dsl.md#amendment-variable-length-unframed-exchange-replies-2026-12-29), not by typed `$length` or `prefix` below. The original text is unchanged.

## Context

Some radios wrap every serial message in a frame: a header, a length, a checksum or CRC, a footer, sometimes an XOR over the bytes. The Quansheng UV-K5 is the first case, and the Baofeng DM-32UV and the Icom clone work in [ham-radio-ui#60](https://github.com/springfield-ham-radio/ham-radio-ui/issues/60) are expected to need the same. The [Protocol DSL](../protocols/dsl.md) (ADR 0002) can only send and match raw bytes, and the engine has no XOR, CRC or checksum support.

Radios also differ by firmware. On Dec 4, 2026 Bryan decided that a driver may be firmware-specific only when the engine checks the radio's firmware version before running that path. The UV-5R config reads an 8-byte identifier as an opaque blob (`{ "bytes": 8 }`); that is not a firmware gate.

[ham-radio-api 18.8.0](https://github.com/springfield-ham-radio/ham-radio-api/pull/47) added the types for this (`RadioFraming`, `RadioSession`, `RadioFirmwareRule`, `extract`, `retry`, `failWhen`, write `verify`, `alignment`, `memoryConfig.protect`, `RadioSessionInfo`) and promised this record. It shipped types only. On Dec 5, 2026 ham-radio-driver 3.9.0 ([PR #56](https://github.com/springfield-ham-radio/ham-radio-driver/pull/56)) added the engine, and ham-radio-utils 4.23.0 ([PR #57](https://github.com/springfield-ham-radio/ham-radio-utils/pull/57)) added the schema and protocol lint.

[ADR 0004](./0004-radio-modules-json-only.md) keeps modules JSON-only. [ADR 0007](./0007-mit-license-no-chirp-code.md) keeps third-party driver code out of the tree.

## Decision

**Framing is config-level, not a step type.** An optional `framing` object on the radio config describes the frame layout (const, length, payload and checksum fields), optional XOR transforms, and decode options. Steps describe the payload only. The engine wraps every send, and unwraps and verifies every reply, for all executors and for `onError` cleanup. A step with `framed: false` sends and receives raw bytes. This follows [ADR 0011](./0011-protocol-onerror.md): control flow around existing steps, not a new executor.

**Order is fixed.** Encode: resolve the payload, fill length and checksum fields, then apply XOR. Decode: undo XOR, then verify the checksum. There is no per-transform stage.

**Checksums.** `algorithm` is a named preset (`crc16-xmodem`, `crc16-ibm-3740`, `crc16-kermit`, `crc16-modbus`, `crc16-arc`, `crc8-smbus`, `sum8`, `xor8`), `{ "crc": { width, poly, init, refIn, refOut, xorOut, check? } }` with Rocksoft parameters, or `{ "sum8": { "complement": "ones" | "twos" } }`. The `"sum8"` preset is shorthand for `{ "sum8": {} }`. When `check` is set, the engine and the schema validator self-test the algorithm against that catalogue value at load. Replies may skip verification with `decode.verifyChecksum: false`; encode always computes the checksum.

**Session payload values.** `$session` emits a per-operation token (random or fixed). `extract` copies a slice of a decoded reply into `$var.<name>` and into `RadioSessionInfo.extracts`. `extract` also works on unframed exchanges. Typed placeholders (`$length:u16le+8`) and `{ "prefix": [...] }` expects (framed links only) cover variable-length replies. `failWhen` matches a reply prefix and fails the step with the author's message before `expect` is checked.

**Verification failures.** A frame whose checksum, length or header is wrong, or that is larger than `decode.maxFrameBytes` (no default; omit it to rely on the step timeout), is a `FrameDecodeError`. It fails the step like any other failure, so `onError` cleanup runs and the original error is rethrown ([ADR 0011](./0011-protocol-onerror.md)). `retry` re-sends the same request up to `attempts` times in total; `on` defaults to `["timeout", "mismatch"]` and a bad frame counts as `mismatch`. `failWhen` (`KnownFailureReplyError`), firmware refusal, write-guard errors, cancel and a closed port are never retried. Each retry attempt clears the receive buffer and the frame decoder, then resends the same bytes. When the last attempt fails, the original error is rethrown unchanged.

**Firmware gate.** An optional `firmware` rule on the radio config names the `variable` that an earlier exchange `extract`s, a `label`, a `match` (`exact`, `prefix`, or `regex` with an optional `semver` range), and `onMismatch`. The engine evaluates it in `executeProtocol` just before the first memory step (`read`, `write`, `catRead`, `catWrite`) in every non-empty `readMemory` and `writeMemory`. The extracting exchange must come earlier in the same list; handshake steps after it may still run. `regex` must match the whole value. For `semver`, the `version` capture is normalised first (numeric parts, leading zeros stripped, so `2.01.31` is `2.1.31`). On a match the action is `pass`. On a mismatch, **write always refuses**; **read warns by default** and may be set to `allow` or `refuse`. A refusal throws `FirmwareMismatchError` (captured value and rule label); the driver records the outcome in `RadioSessionInfo.firmware` (also after failure) and exposes it with `getLastSessionInfo()`. HamBench marks a `warn` read image read-only for that driver. A config without `firmware` has no gate. One config has one rule: one firmware family per config, and `id.family` only groups such configs in the catalog.

**Write guards.** Shipped in the same driver release because the types are public: `memoryConfig.protect` refuses a write plan that would upload into a protected range (`ProtectedRangeWriteError`; AES key, calibration); `alignment` refuses misaligned chunks (`WriteAlignmentError`); `verify` reads each chunk back when the step defines it and `RadioWriteOptions.verify` is not `false` (`WriteVerifyError`). The first two are checked for `write` steps when the plan is built, before any step of the operation runs; `verify` runs after each chunk. `session.idleTimeoutMs`, when set, makes the engine throw `ProgrammingModeIdleError` if the gap since the last accepted reply is longer.

**Where the code lives.** Pure framing logic (checksums, frame encode and decode, extract, schema and semantic validation) lives in ham-radio-utils so module repos can test captured frames without a serial port. Firmware-rule evaluation and the `semver` package live in ham-radio-driver (decided Dec 4 2026). The driver also does serial I/O, retry and wiring.

**Third-party sources.** CHIRP, k5prog and custom firmware may be read for protocol facts (frame layout, CRC parameters, XOR keys, magic bytes, firmware strings) and re-expressed as JSON. No code is copied ([ADR 0007](./0007-mit-license-no-chirp-code.md)). Fixtures come from our own captures. A driver for custom firmware is a separate config with its own `firmware` rule.

**Semver and release order.** All additions are optional and additive.

| Repo | Release | Notes |
| --- | --- | --- |
| ham-radio-api | minor **18.8.0** (shipped) | types only; HamBench may bundle **18.9.1** or newer |
| ham-radio-utils | minor **4.23.0** (shipped) | schema and protocol lint; api `^18.8.0` |
| ham-radio-driver | minor **3.9.0** (shipped) | engine, gate, guards, codec in-driver |
| ham-radio-utils | minor **4.24.0** (shipped) | pure codec, checksums, extract moved from driver |
| ham-radio-driver | minor **3.10.0** / **3.10.1** (shipped) | imports codec from utils; gate and framing fixes below |
| ham-radio-utils | minor **4.25.0** / **4.26.0** (shipped) | footer-delimited layouts in codec/lint, `minApiVersion` floor, CRC `check` self-test, remaining semantic lint |
| ham-radio-ui | app release [**#374**](https://github.com/springfield-ham-radio/ham-radio-ui/pull/374) (merged) | firmware mismatch UI, read-only `warn`, write-verify preference |
| radio-module-template | minor | framed example and validation |
| ham-radio-docs | no npm | this record, DSL page, vendored schema (**step 2c**) |
| ham-radio-driver | minor **3.11.0** (planned) | footer-delimited framing on the serial path |

A config that uses `framing`, `session`, `firmware`, `protect`, or a step `extract`, `retry`, `failWhen`, `framed`, `verify` or `alignment` must set `minApiVersion` to at least **18.8.0**, and the utils schema validator rejects it otherwise. HamBench compares that field at install time (official catalog and local or beta zips) to the bundled `@springfield/ham-radio-api` package version. The floor means "a HamBench build that bundles driver 3.10.x or newer", so HamBench bumps api, utils and driver in one change. Loose JSON installs are not checked today. Adding framing to an existing config is a major bump of that config's `version` ([ADR 0006](./0006-per-driver-config-semver.md)).

**Out of scope for this record.** Unsolicited frame streams and high-bit encoding (Icom IC-2730A needs a new step type and its own record, per [ADR 0002](./0002-protocol-dsl.md)); CI-V address-byte swap (deferred until a real CI-V radio); choosing a config by detected firmware (a later "detect firmware" button may offer catalog siblings in the same `id.family`); more than one firmware rule per config; firmware flashing; encryption; catalog `family` / `firmware` fields (phase 4: registry whitelist, catalog schema, pack/sync, HamBench grouping).

## Implementation status (2026-12-18)

**Shipped.**

- **ham-radio-api 18.8.0** — public types (`RadioFraming`, `RadioSession`, `RadioFirmwareRule`, `RadioSessionInfo`, write guards, and related step fields). Newer HamBench builds may bundle **18.9.1** or later; the floor for framed configs remains **18.8.0**.
- **ham-radio-utils 4.26.0** — vendored `radio-protocol-schema.json` and protocol lint. **4.24.0** moved the pure framing codec (checksums, frame encode/decode, `extract`) from the driver unchanged. **4.26.0** adds footer-delimited layouts (header/payload/footer without a `length` field), enforces `minApiVersion >= 18.8.0` when those features are used, CRC `check` self-test at load, and the remaining semantic lint checks from this record (`retry.attempts` bound, firmware `extract`, `protect` placement, XOR `covers`, and related rules).
- **ham-radio-driver 3.10.1** — imports the codec from utils; **semver** normalisation on the `version` capture before range checks; anchored `regex` (whole value); refusal **message** template; clears stale receive residue before framed sends; write verify runs after the step `delay`; `getLastSessionInfo` / session metadata. **3.9.0** introduced framing, gate, guards, retry, and `failWhen`. Footer-delimited framing on the live serial path is still **3.11.0** (utils codec and lint already accept the layout).
- **ham-radio-ui [PR #374](https://github.com/springfield-ham-radio/ham-radio-ui/pull/374)** (merged) — progress title **"Unsupported firmware"** on refusal; session-only read-only banner and disabled writes when a read ends in firmware `warn`; Preferences → Backups **"Verify writes (read back each block)"** toggle, default on, passed as `writeRadio` `options.verify`.
- **ham-radio-docs (step 2c)** — this ADR status, [Protocol DSL](../protocols/dsl.md) sections, [ADR 0002](./0002-protocol-dsl.md) cross-link, vendored schema at utils **4.26.0**, regenerated [config reference](../config-reference.md).

**Follow-ups (not yet true):**

1. **Driver footer-delimited serial framing** (driver **3.11.0**) — length-less layouts work in utils for offline fixtures; the driver still expects a `length` field on the wire until that release.
2. **radio-module-template** — framed example config and validation in the manufacturer template repo.
3. **Driver example** — ship `examples/fake-framed-radio.ts` in ham-radio-driver if not already on `main`.

## Options considered

**A framing step type, one per frame.** Rejected. Every step would repeat the header, length and CRC, and a typo in one step would send a bad frame.

**Per-radio framing code or packers.** Rejected. Modules are JSON-only ([ADR 0004](./0004-radio-modules-json-only.md)); a packer is for CAT line parsing, not for a link layer.

**Config-level `framing` wrapping every step.** Accepted.

**Treat the ident blob as the firmware gate.** Rejected. It is opaque, unlabelled and carries no version.

**Check firmware only in module CI or documentation.** Rejected. Bryan's rule is that the engine checks the radio.

**Evaluate the gate immediately after the extracting exchange.** Rejected in favour of just before the first memory step (decided Dec 4 2026), so later handshake exchanges can still run.

**`semver` library on the raw string.** The package is used (decided Dec 4 2026, as a ham-radio-driver dependency); a `version` capture is normalised first so `2.01.31` can be compared.

**Put the codec in the driver.** Rejected. Module tests would need the driver and a mock port to check a captured frame.

## Consequences

- A framed, checksummed radio (UV-K5 stock firmware) can be described in JSON; with driver **3.10.1** and utils **4.26.0**, HamBench refuses writes to firmware the config was not written for and warns on read mismatch. UV-5R, TH-F6, TH-D74 and TM-D710A configs do not change.
- Simple CI-V (header plus footer, `discardEcho`) is described in utils **4.26.0**; driver serial support lands in **3.11.0**. The Icom IC-2730A ([ui#60](https://github.com/springfield-ham-radio/ham-radio-ui/issues/60)) is **not** unblocked: it still needs a receive-only stream step and high-bit encoding. Sniffer frame decoding comes after a stock hardware read (decided Dec 4 2026).
- A config that uses these features cannot be installed in a HamBench older than the floor. Older engines ignore unknown top-level keys, so the `minApiVersion` check is what keeps `firmware` and `protect` from being skipped.
- Read `warn` is shown in the UI, logged, and leaves the session image read-only until a passing read or loading a memory file; refusal is `FirmwareMismatchError`. Write verify follows the global Preferences → Backups toggle (default on).
- Module authors writing a firmware-specific config set `firmware`, record the firmware they tested on, and use `id.family` only for catalog grouping.
- Documentation: [Protocol DSL](../protocols/dsl.md), [ADR 0002](./0002-protocol-dsl.md), vendored schema and config reference at utils **4.26.0**.
