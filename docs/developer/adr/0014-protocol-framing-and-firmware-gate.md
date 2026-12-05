# ADR 0014: Protocol framing layer and firmware gate

- **Status:** Proposed
- **Date:** 2026-12-04
- **Related:** [ADR 0002](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0002-protocol-dsl.md) (Protocol DSL), [ADR 0004](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0004-radio-modules-json-only.md) (JSON only), [ADR 0006](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0006-per-driver-config-semver.md) (config semver), [ADR 0007](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0007-mit-license-no-chirp-code.md) (MIT, no CHIRP code), [ADR 0009](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0009-per-radio-modules.md) (one package per radio), [ADR 0011](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0011-protocol-onerror.md) (`onError`), [ham-radio-ui#60](https://github.com/springfield-ham-radio/ham-radio-ui/issues/60) (Icom IC-2730A)

Code paths below were read in local checkouts: ham-radio-driver 3.8.2, ham-radio-api 18.7.0, ham-radio-utils 4.22.0. Shipped implementations: ham-radio-driver v3.9.0, ham-radio-api v18.8.0 (PR 47), ham-radio-utils v4.23.0. Open questions Q2, Q4–Q8 and Q11 were decided (see [Decisions](#decisions-4-december-2026)); Q3 was deferred; see [Q9](#q9-catalog-fields-family-and-firmware) for catalog metadata.

## Context

The Protocol DSL ([ADR 0002](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0002-protocol-dsl.md)) sends a token array and checks a reply against a token array. Every byte on the wire has to be written out in the config. That works for Baofeng UV-5R and Kenwood clone mode, which put no checksum around their blocks.

The Quansheng UV-K5 family wraps every command in a frame: a constant header, a 16-bit length, the payload plus a CRC-16 that are both XORed with a repeating 16-byte key, and a constant footer (Quansheng UV-K5 programming protocol (internal note, not published)). The CRC depends on the address, so no fixed token array can describe a read or write. ADR 0002 already lists Icom IC-2730A (#60) as blocked on per-frame checksums.

Facts from the current engine that this record changes:

- `resolveSendTokens` in [`src/utils/token-utils.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/token-utils.ts) emits `$length` and `$chunkSize` as `getChunkLength(context) & 0xff`, one byte. Quansheng needs a little-endian 16-bit length equal to chunk length + 8 (write) or + 4 (read reply).
- `getExpectedLength` in [`src/utils/expect-matcher.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/expect-matcher.ts) sizes every reply before reading it. It counts `$data` as the chunk length and every other token as one byte (or `addressSize`). Framed replies carry their own length and should be sized from it.
- `SendReceiveOperation.sendData` in [`src/utils/protocol-operations.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/protocol-operations.ts) writes the resolved tokens straight to `context.port.write`. `ProtocolOperationTemplate.execute` reads with `readFixedLengthWithResidue` (from [`src/utils/port-receive-residue.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/port-receive-residue.ts)) or `startReadUntilDelimiter`, then `handleData` matches the raw bytes. There is no layer between tokens and the port.
- `handleData` stores the raw reply in `context.variables` as `lastReceivedData`. Nothing can keep part of a reply under a name, and nothing checks a value before a write starts.
- `ProtocolInterpreter.executeProtocol` in [`src/protocol-interpreter.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/protocol-interpreter.ts) runs read and write steps. Session token, frame codec, the firmware gate, and write-plan validation must live there (and in `ensureSession` in [`src/utils/ensure-session.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/ensure-session.ts)), not only in `RadioDriver`, because HamBench's chained pre-write backup calls the interpreter directly and may skip hello exchanges.
- `RadioWriteStep.write.skip` (in `ham-radio-api` [`src/radio/protocol.ts`](https://github.com/springfield-ham-radio/ham-radio-api/blob/main/src/radio/protocol.ts)) skips whole chunks that overlap a range. It is per step and silent. There is no config-wide never-write list, no read-back verify and no retry.
- A grep of `ham-radio-driver`, `ham-radio-api` and `ham-radio-utils` for `xor`, `crc`, `checksum` finds nothing. The protocol JSON schema is [`ham-radio-utils/src/schemas/radio-protocol-schema.json`](https://github.com/springfield-ham-radio/ham-radio-utils/blob/main/src/schemas/radio-protocol-schema.json) (definitions `exchangeStep`, `readStep`, `writeStep`, `byteToken`, `expect`, `onError`, ...). `radio-module-template/src/shared/schemas/` holds only `channel-schema.json` and `settings-schema.json`, so the template needs no schema change.

Quansheng firmware families (stock, egzumer, F4HWN for K5 V1, F4HWN v7 for UV-K1 and K5 V3) use different memory layouts behind the same frame. Bryan's direction (Dec 4 2026): a driver may be specific to one firmware, provided the engine checks the firmware version.

### Clean-room rule

This design and every config, test vector and fixture that comes from it use **protocol facts only**: frame layout, key bytes, CRC parameters, command IDs and field positions. No code from CHIRP, k5prog, the egzumer firmware or the F4HWN firmware or its CHIRP driver is copied, translated or adapted. Byte vectors in this record were computed by a throwaway script written from the facts table below. The script is not committed. This follows [ADR 0007](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0007-mit-license-no-chirp-code.md).

Where each fact used here is publicly described:

| Fact | Public description | How confirmed |
| --- | --- | --- |
| Frame `AB CD`, u16 LE length of payload, payload + CRC XORed, `DC BA` | sq5bpf, [uvk5-reverse-engineering](https://github.com/sq5bpf/uvk5-reverse-engineering) README (CC-BY-SA-4.0) | Reproduced from the CPS captures in that repo with an own script (Quansheng UV-K5 programming protocol (internal note, not published)) |
| XOR key `16 6C 14 E6 2E 91 0D 40 21 35 D5 40 13 03 E9 80`, index restarts at payload byte 0 | Same README | Same |
| CRC-16/XMODEM (width 16, poly 0x1021, init 0, no reflection, xorout 0), LE, over cleartext payload | Same README; parameters as named in the public [CRC catalogue](https://reveng.sourceforge.io/crc-catalogue/16.htm) | Same; check value `0x31C3` for `"123456789"` |
| Reply CRC field decodes to `FF FF` | Same README | Same captures |
| Hello `0x0514` with a 4-byte session value, reply `0x0515`, version string at payload offset 4 | Same README and captures | Decoded from the captures (`k5_2.01.23`) |
| Read `0x051B` / reply `0x051C`, write `0x051D` / reply `0x051E`, reboot `0x05DD`, field order | Same captures | Every frame in `sample_read.txt` and `sample_write.txt` parses this way |
| 38400 baud 8N1 | k5prog [README](https://github.com/sq5bpf/k5prog) (prose, not code) | Not checked on hardware |
| Session value must repeat in every command, about 6 s idle timeout, 0x80 max read, writes in 8-byte units | Recorded as radio behaviour in the Quansheng note, which took it from reading firmware sources | **Behaviour only, to confirm on Bryan's radio before phase 2.** No firmware code is reused |

Fixtures in repos must be Bryan's own dumps and captures. The sq5bpf captures are CC-BY-SA, so they are a check during development, not committed fixtures.

## Decision

Add three things to the DSL, shipped together in `ham-radio-api`, `ham-radio-utils`, `ham-radio-driver` and `ham-radio-docs` (the ADR 0002 convention), with no new step type:

1. A config-level **`framing`** definition that wraps every `send` and unwraps every reply. Steps keep describing the payload only.
2. **Typed placeholders** (`$length:u16le+8`, `$address:u24le`, `$session`, `$var.name`) that lift the one-byte limit.
3. A **firmware gate**: an `extract` option on exchanges and a config-level `firmware` rule that the interpreter checks before the first `read`, `write`, `catRead`, or `catWrite` step.

Supporting pieces, only because Quansheng needs them: a `session` token, `retry`, write `verify`, write `alignment`, a `prefix` expect form, and a config-wide `memoryConfig.protect` list.

Firmware-specific configs are separate radios in the catalog, grouped by a new optional `id.family` (see [ADR 0009 fit](#adr-0009-fit-several-firmware-configs-for-one-radio)).

### 1. Framing

`framing` is an ordered `layout` of fields, a list of `transforms`, and `decode` options.

```json
"framing": {
  "layout": [
    { "id": "header",  "type": "const",    "bytes": ["0xAB", "0xCD"] },
    { "id": "len",     "type": "length",   "size": 2, "endianness": "little", "counts": ["payload"] },
    { "id": "payload", "type": "payload" },
    { "id": "crc",     "type": "checksum", "algorithm": "crc16-xmodem", "endianness": "little", "covers": ["payload"] },
    { "id": "footer",  "type": "const",    "bytes": ["0xDC", "0xBA"] }
  ],
  "transforms": [
    { "type": "xor", "covers": ["payload", "crc"],
      "key": ["0x16","0x6C","0x14","0xE6","0x2E","0x91","0x0D","0x40","0x21","0x35","0xD5","0x40","0x13","0x03","0xE9","0x80"] }
  ],
  "decode": { "verifyChecksum": false, "resync": "header", "maxFrameBytes": 256 }
}
```

**Field types.**

| `type` | Fields | Meaning |
| --- | --- | --- |
| `const` | `bytes` (byte tokens) | Fixed bytes. On decode they must match. |
| `length` | `size` (1 to 4), `endianness`, `counts` (field ids, may include its own id), `adjust` (signed integer, default 0) | Value = sum of the sizes of the counted fields + `adjust`. On decode the reader uses it to know how many bytes follow. |
| `payload` | (optional `escape` **reserved, not shipped**) | The bytes produced by the step's `send`, or matched by its `expect`. Exactly one per layout. |
| `checksum` | `algorithm` (preset name or a `crc` object), `endianness`, `covers` (field ids), `size` (implied by the algorithm) | Computed over the **cleartext** of the covered fields, in layout order. |

**Shipped in v3.9.0:** every layout must include a `length` field; `createFrameCodec` and utils lint reject layouts without one. Terminator-only layouts (CI-V) and trailing-checksum layouts without an explicit length field are **future work** — do not use them in configs until the driver and lint are extended.

**Checksum algorithms.** Presets use the parameter names from the public CRC catalogue (Rocksoft model). A custom CRC is an object.

| Preset | width, poly, init, refIn, refOut, xorOut | Check value for ASCII `123456789` |
| --- | --- | --- |
| `crc16-xmodem` | 16, 0x1021, 0x0000, false, false, 0x0000 | 0x31C3 |
| `crc16-ibm-3740` (CCITT-FALSE) | 16, 0x1021, 0xFFFF, false, false, 0x0000 | 0x29B1 |
| `crc16-kermit` | 16, 0x1021, 0x0000, true, true, 0x0000 | 0x2189 |
| `crc16-modbus` | 16, 0x8005, 0xFFFF, true, true, 0x0000 | 0x4B37 |
| `crc16-arc` | 16, 0x8005, 0x0000, true, true, 0x0000 | 0xBB3D |
| `crc8-smbus` | 8, 0x07, 0x00, false, false, 0x00 | 0xF4 |
| `sum8` | 8-bit sum, modulo 256 | 0xDD |
| `xor8` | XOR of all bytes | 0x31 |

JSON Schema allows `width` 8, 16, 24, or 32 on a custom CRC; the driver rejects non-whole-byte widths when it builds the codec.

Custom form: `"algorithm": { "crc": { "width": 16, "poly": "0x1021", "init": "0x0000", "refIn": false, "refOut": false, "xorOut": "0x0000" } }`. For negated sums use `"algorithm": { "sum8": { "complement": "ones" | "twos" } }`. The engine runs the catalogue check value as a self-test when it loads a custom CRC, and rejects the config if `check` is given and does not match.

**Transforms.** `xor` XORs the covered fields (in layout order, as one run) with `key` repeated. The key index starts at 0 at the first covered byte (`"keyStart": "span"`, the default) or at the first byte of the frame (`"frame"`). Order is fixed and documented:

- Encode: resolve tokens to the payload, compute length and checksum over cleartext, apply transforms to covered fields, emit fields in layout order.
- Decode: resync on the header, read the length, reject if the whole frame would exceed `maxFrameBytes`, read the rest, undo transforms, verify checksums unless `verifyChecksum` is false, then apply `failWhen` and `expect` to the cleartext payload.

**Reserved (not in api/schema/driver v3.9.0):** a future `"stage": "beforeChecksum"` transform order for protocols that checksum obfuscated bytes. **Shipped:** encode computes checksum over cleartext, applies XOR, emits fields; decode undoes XOR, then verifies checksum (`verifyChecksum` false accepts mismatches such as Quansheng `FF FF`). Further transform types (byte stuffing, hex-ASCII, high-bit 7-bit packing for Icom clone mode) are reserved names; each one gets added with its own vectors when a radio needs it.

**Decode options.**

| Option | Default | Meaning |
| --- | --- | --- |
| `verifyChecksum` | `true` | `false` skips the check. Quansheng replies carry `FF FF`, so its configs set `false`. Encode always computes it. |
| `resync` | `"header"` | Discard bytes until the header matches (stale bytes, line noise, a radio echo). `"none"` makes any junk an error. |
| `maxFrameBytes` | none | Maximum **whole-frame** size in bytes (every layout field). Exceeding it is an error on decode and encode. Quansheng configs use `256`. |
| `discardEcho` | `false` | Drop a received frame that is byte-identical to the frame just sent (single-wire buses such as CI-V). |
| `interByteTimeout` | none | **Reserved, not shipped in v3.9.0.** Milliseconds of silence inside a frame. The step `timeout` still bounds the whole reply. |

**Scope.** `framing` applies to every exchange, `read` and `write` step and to `onError` cleanup. A step sets `"framed": false` to send and receive raw bytes (a wake-up byte, a baud probe). One `framing` object per config (decided Dec 4 2026). Named alternatives (`framings` plus `"framing": "<name>"` on a step) wait until a radio needs to change framing mid-session.

**What `send` and `expect` mean under framing.** They describe the payload. `send` tokens build the payload. The reply is read with the frame reader, not `getExpectedLength`; `expect` is matched against the decoded payload. Existing expect forms keep their meaning on the payload. One new form, `{ "prefix": [tokens] }`, matches the start of a payload whose length is not fixed (version replies differ between firmware). **Prefix tokens must be literal bytes** (no placeholders).

#### Genericity: non-Quansheng examples

> **Future work (not supported in driver v3.9.0):** example only; requires a `length` field or engine changes.

Icom CI-V (preamble `FE FE`, destination address, controller address, command, data, terminator `FD`; no length and no checksum on CI-V itself; described in Icom's public CI-V reference sections of radio manuals). Interim shape, addresses in the payload:

```json
"framing": {
  "layout": [
    { "id": "pre",  "type": "const", "bytes": ["0xFE", "0xFE"] },
    { "id": "payload", "type": "payload" },
    { "id": "end",  "type": "const", "bytes": ["0xFD"] }
  ],
  "decode": { "resync": "header", "discardEcho": true }
}
```

This shows a terminated layout and echo dropping. CI-V replies swap the `to` and `from` address bytes. Until a real CI-V radio is available (Q3, deferred), treat those addresses as part of the payload: put `FE FE` and `FD` in the layout, and put destination, controller and command bytes in the step's `send` / `expect`. A later `"decodeAs"` field or a separate decode layout can be added if a real radio shows that is not enough.

Clone protocols that end a block with an 8-bit sum (a common shape in older clone formats). Illustrative shape only, not a claim about a specific radio's bytes:

```json
"framing": {
  "layout": [
    { "id": "cmd",     "type": "const", "bytes": ["W"] },
    { "id": "payload", "type": "payload" },
    { "id": "sum",     "type": "checksum", "algorithm": "sum8", "covers": ["payload"] }
  ],
  "decode": { "verifyChecksum": true }
}
```

Here the layout has neither `length` nor terminator — **not loadable in v3.9.0** (see note above). When supported, reply sizing would fall back to step `expect` for the payload plus fixed field sizes.

### 2. Typed placeholders

Placeholders gain an optional type and offset: `$<name>[:<type>][<+|-><n>]`.

| Type | Bytes |
| --- | --- |
| `u8` | 1 |
| `u16le`, `u16be` | 2 |
| `u24le`, `u24be` | 3 |
| `u32le`, `u32be` | 4 |

- `$length:u16le+8` is the current chunk length plus 8, as two little-endian bytes. `$address:u24le` overrides `memoryConfig.addressSize` for one token. `$block`, `$chunkSize` and `$length` accept the same suffixes.
- An untyped `$length` and `$chunkSize` stay one byte and `$address` stays `addressSize`/`addressEndianness`, so every shipped config is unchanged.
- A value that does not fit the type is an error, not a silent `& 0xff`.
- `$session` expands to the session token (below). `$var.<name>` expands to an extracted value (bytes, or an integer with a type suffix).
- `getExpectedLength`, `matchExpect` and `extractExpectData` use the same width table, so a typed token in `expect` is matched at its real width.
- **Typed `$length` in `expect`:** reads the integer from the reply and **subtracts** the offset to size `$data` (for example `$length:u16le+4` reading `14 00` gives 16 data bytes). A later **untyped** `$length` in the same pattern must equal the low byte of that size; it is not compared to the planned chunk length.
- **Untyped** `$address` and `$block` use `memoryConfig.addressSize` and `addressEndianness`; only untyped `$length` / `$chunkSize` use one byte on send (`& 0xff` is **not** applied — typed overflow throws).

### 3. Firmware gate

**Naming:** exchange `extract` is not the TH-D74 top-level sniffer `capture` address list — unrelated fields.

**Extract.** Exchange steps (and only exchange steps) get `extract`: name to slice of the decoded payload.

```json
"extract": {
  "firmwareVersion": { "offset": 4, "length": 16, "type": "ascii", "trim": "nul" }
}
```

`type` is `ascii`, `bytes`, `hex`, or one of the integer types above. `trim: "nul"` cuts at the first `00` (Quansheng pads the version field after the NUL). Extracted values live in `context.variables` under `var.<name>` for the rest of that session and are logged by the UI logger.

**Rule.** A config-level `firmware` object:

```json
"firmware": {
  "variable": "firmwareVersion",
  "label": "Quansheng stock firmware 2.01.x",
  "match": { "prefix": "k5_2.01." },
  "onMismatch": { "write": "refuse", "read": "warn" },
  "message": "This driver is for Quansheng stock firmware 2.01.x. The radio reports {value}."
}
```

- `match` is one of `{ "exact": ["..."] }`, `{ "prefix": "..." }` (or a list), `{ "regex": "..." }`, or `{ "regex": "...(?<version>\\d+\\.\\d+\\.\\d+)...", "semver": ">=7.0.0 <7.1.0" }` (the named `version` group, or group 1, is compared with the semver range when `semver` is set).
- `onMismatch.write` is `refuse` (the only value allowed for write). `onMismatch.read` is `refuse`, `warn` (default) or `allow`. For the stock UV-K5 config, decided Dec 4 2026: `match` is the prefix `k5_2.01.` (that is, `k5_2.01.*`) for both read and write. Widen that prefix only after more stock version strings have been seen on real radios.
- The check runs in `ProtocolInterpreter.executeProtocol` just before the first `read`, `write`, `catRead` or `catWrite` step, so the handshake can run and nothing in memory is read or written until it passes.
- If the variable was never extracted by then, the config is wrong and the engine stops with that error (this is also a schema-lint error in `ham-radio-utils`).
- A write mismatch throws `FirmwareMismatchError` (carrying the extracted value, the rule label and the config id). It goes through the existing `rethrowAfterCleanup` path, so `onError` cleanup steps run ([ADR 0011](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0011-protocol-onerror.md)).
- A read with `warn` (the default when `onMismatch.read` is omitted) completes, logs a warning, and records `firmware.matched: false` and `action: "warn"` in `getLastSessionInfo()`. **HamBench follow-up (not shipped in v3.9.0):** treat that loaded image as session read-only in the UI.
- `match` with `regex` uses an **unanchored** `RegExp.exec` (use `^…$` in the pattern for a full-string match). With `semver`, the named `version` group (or capture group 1) must be valid semver.
- `FirmwareCaptureMissingError` is thrown when the gate runs without an extract for `firmware.variable`.
- No `firmware` block means no gate, as today.

### 4. Supporting pieces

**Session token.** `"session": { "token": { "length": 4, "value": "random" } }`, or a fixed `"value": ["0x..", ...]` (`length` 1–32 in schema). One value per read or write session, emitted by `$session`. Quansheng uses four bytes; it accepts any value as long as every command repeats it. `idleTimeoutMs` is not a hard engine timeout — before each exchange attempt the driver throws `ProgrammingModeIdleError` when no accepted reply arrived within that window. Tests inject a fixed value.

**Retry.** `"retry": { "attempts": 5, "delayMs": 200, "on": ["timeout", "mismatch"] }` on an exchange, and on `read` / `write` per chunk (`read.ack` inherits `read.retry`; write `verify` uses `write.retry`). Default is no retry; when `retry` is set, `on` defaults to both `timeout` and `mismatch`. Clears serial residue and resets the frame decoder before each re-send. A retried exchange re-sends the same frame (same session token).

**Known failure replies.** `failWhen.prefix` must be literal bytes. `"failWhen": [{ "prefix": ["0x18", "0x05"], "message": "The radio is in firmware update mode. Turn it off and on normally, then try again." }]` on an exchange gives a clear error instead of "Invalid response pattern". Quansheng radios in bootloader mode send `0x0518` frames.

**Write verify.** `"verify": { "send": [...], "expect": [... "$data" ...] }` on a `write` step is the recipe: after each accepted chunk, re-read it and compare the extracted `$data` with the bytes just written. A difference stops the write with the address. Presence of `verify` means the radio supports this; it does not force it on every write.

**HamBench write-verify preference (planned, not shipped in v3.9.0).** Assumption: default ON when implemented. Verify doubles write time, so a user who wants speed can turn it off.

**Where the toggle lives.** Global, not per radio, in Preferences → Backups, as a second write-safety switch next to automatic image backups. That section already owns pre-write safety (`RadioImageBackupsPreference`, localStorage key `ham-radio-image-backups`, default on, a missing or corrupt document stays on; see [`app/utils/radio-image-backup.ts`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/app/utils/radio-image-backup.ts) and [`app/pages/preferences.vue`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/app/pages/preferences.vue)). Drivers is for installing modules; Radios is for saved-radio identity. The same parse / persist pattern applies: a new key such as `ham-radio-write-verify`, `enabled !== false` means on. A per-radio override is not needed for phase 1.

**How it reaches the driver.** Add an optional argument to `writeRadio`, without changing the existing three-parameter call:

```ts
writeRadio(serialPortPath, data, progressIndicator, options: { verify?: boolean } = {}): Promise<void>  // interface: options?
```

- `options.verify === false`: skip the verify exchange even if the step has a `verify` block.
- `options.verify === true`, or the argument omitted: run `verify` when the step has it. Omitting keeps CLI use and unit tests safe by default.
- If the step has no `verify` block, the option is a no-op.

The same flag must be set on `ProtocolContext` (for example `verifyEnabled`) so paths that do not go through `RadioDriver.writeRadio` still honour it. Today [`app/composables/useRadio.ts`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/app/composables/useRadio.ts) `writeToRadio` calls `driver.writeRadio(...)`, and [`app/utils/radio-chained-clone-write.ts`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/app/utils/radio-chained-clone-write.ts) calls `interpreter.executeProtocol` directly for the chained pre-write backup path; `writeRadioImageForMenuCapture` is a third caller. All three must pass the preference.

**Write alignment.** `"alignment": 8` on a `write` step: every chunk start and length must be a multiple of 8, checked in [`src/utils/write-plan.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/write-plan.ts) (`buildWriteChunkPlans`), called from `executeProtocol` before step 0 (and when a write buffer is provided).

**Never-write ranges.** `memoryConfig.protect: [{ "startAddress": 7424, "endAddress": 8191, "reason": "calibration" }]`. Unlike `skip`, which quietly drops chunks, `protect` is a hard rule: `buildWriteChunkPlans` walks every write step; if any planned chunk (after per-step `skip`) overlaps a protected range, the driver refuses the whole write before sending anything. Reads are not affected, so a full backup still includes calibration. Authors keep writable segments clear of protected ranges, and the schema lint in `ham-radio-utils` flags overlaps at CI time. `skip` keeps its current meaning.

### Example: Quansheng UV-K5, stock firmware

Sketch for a planned `radio-module-quansheng` package (`configs/quansheng-uvk5-stock.json`). Not tested on a radio. **Segments are disjoint** and tile 8192 bytes (0–8191); the packed image size is the sum of segment spans. Writable `channels`, `attributes`, `settings`, and `names` are separate from a `misc` gap and `calibration` tail; protected ranges block writes only (reads still include calibration in a full backup).


```json
{
  "$schema": "https://springfield-ham-radio.com/schemas/radio-config-v1.json",
  "id": {
    "model": "quansheng-uvk5-stock",
    "name": "Quansheng UV-K5 (stock firmware)",
    "manufacturer": "Quansheng",
    "family": "quansheng-uvk5"
  },
  "version": "1.0.0",
  "minApiVersion": "18.8.0",
  "serialConfig": { "baudRate": 38400, "dataBits": 8, "stopBits": 1, "parity": "none" },
  "framing": { "$ref": "../src/shared/quansheng-k5-framing.json" },
  "session": { "token": { "length": 4, "value": "random" } },
  "firmware": {
    "variable": "firmwareVersion",
    "label": "Quansheng stock firmware 2.01.x",
    "match": { "prefix": "k5_2.01." },
    "onMismatch": { "write": "refuse", "read": "warn" },
    "message": "This driver is for Quansheng stock firmware 2.01.x. The radio reports {value}."
  },
  "memoryConfig": {
    "chunkSize": 128,
    "addressSize": 2,
    "addressEndianness": "little",
    "segments": {
      "channels":   { "startAddress": 0,    "endAddress": 3423 },
      "attributes": { "startAddress": 3424, "endAddress": 3631 },
      "settings":   { "startAddress": 3632, "endAddress": 3919 },
      "names":      { "startAddress": 3920, "endAddress": 7119 },
      "misc":       { "startAddress": 7120, "endAddress": 7423 },
      "calibration": { "startAddress": 7424, "endAddress": 8191 }
    },
    "protect": [
      { "startAddress": 3888, "endAddress": 3903, "reason": "AES key" },
      { "startAddress": 7424, "endAddress": 8191, "reason": "calibration and unmapped" }
    ]
  },
  "readMemory": [
    {
      "description": "Hello and firmware version",
      "send": ["0x14", "0x05", "0x04", "0x00", "$session"],
      "expect": { "prefix": ["0x15", "0x05"] },
      "extract": { "firmwareVersion": { "offset": 4, "length": 16, "type": "ascii", "trim": "nul" } },
      "failWhen": [{ "prefix": ["0x18", "0x05"], "message": "The radio is in firmware update mode. Turn it off and on normally, then try again." }],
      "retry": { "attempts": 5, "delayMs": 200, "on": ["timeout"] },
      "timeout": 1000
    },
    {
      "description": "Read EEPROM",
      "read": {
        "segments": [
          "channels",
          "attributes",
          "settings",
          "names",
          "misc",
          "calibration"
        ],
        "send":   ["0x1B", "0x05", "0x08", "0x00", "$address", "$length", "0x00", "$session"],
        "expect": ["0x1C", "0x05", "$length:u16le+4", "$address", "$length", "0x00", "$data"],
        "timeout": 1000
      }
    }
  ],
  "writeMemory": [
    {
      "description": "Hello and firmware version",
      "send": ["0x14", "0x05", "0x04", "0x00", "$session"],
      "expect": { "prefix": ["0x15", "0x05"] },
      "extract": { "firmwareVersion": { "offset": 4, "length": 16, "type": "ascii", "trim": "nul" } },
      "retry": { "attempts": 5, "delayMs": 200, "on": ["timeout"] },
      "timeout": 1000
    },
    {
      "description": "Write channels, attributes and names",
      "write": {
        "segments": ["channels", "attributes", "names"],
        "chunkSize": 128,
        "alignment": 8,
        "send":   ["0x1D", "0x05", "$length:u16le+8", "$address", "$length", "0x00", "$session", "$data"],
        "expect": ["0x1E", "0x05", "0x02", "0x00", "$address"],
        "verify": {
          "send":   ["0x1B", "0x05", "0x08", "0x00", "$address", "$length", "0x00", "$session"],
          "expect": ["0x1C", "0x05", "$length:u16le+4", "$address", "$length", "0x00", "$data"]
        },
        "timeout": 1000
      }
    },
    { "description": "Reboot radio", "send": ["0xDD", "0x05", "0x00", "0x00"] }
  ]
}
```

`src/shared/quansheng-k5-framing.json` is the `framing` object from section 1. The `0x00` after `$length` in the write command is the "allow password" byte, left 0 so the power-on password bytes are never changed. `chunkSize` 128 works for the 80- and 96-byte tail chunks because `$length:u16le+8` follows the actual chunk length.

The other two configs differ only in `id`, `firmware`, `memoryConfig` and the memory map:

| Config | `firmware.match` | Notes |
| --- | --- | --- |
| `quansheng-uvk5-egzumer.json` | Prefix to be taken from a hello captured on Bryan's radio (expected to start `EGZUMER`, unverified) | Same addresses as stock for channels and names; different settings map |
| `quansheng-uvk1-f4hwn-v7.json` | `regex` + `semver` `>=7.0.0 <7.1.0`, string to be taken from a capture (expected `F4HWN v7.0.0`, unverified) | 0xB200-byte virtual image, 1024 channels, protect calibration 0xB000 to 0xB1FF and the 0xA138 to 0xA147 key block; F4HWN warns the layout changes between releases, so the range is narrow on purpose. A later layout ships as a new model id (`quansheng-uvk1-f4hwn-v8`), not a major bump of this config (decided Dec 4 2026). |

### Worked example: one read, byte by byte

Computed with the throwaway script from the facts table; no radio involved. The same script reproduces the three frames already listed in the Quansheng note (hello, reboot, read 0x0E70), which is the check that it is right.

**Request.** Read 16 bytes at 0x0000, session token `6A 39 57 64`.

1. Tokens to payload: `"0x1B","0x05","0x08","0x00"` give `1B 05 08 00`; `$address` (2 bytes LE) gives `00 00`; `$length` gives `10`; `"0x00"` gives `00`; `$session` gives `6A 39 57 64`.
   Payload (12 bytes): `1B 05 08 00 00 00 10 00 6A 39 57 64`
2. `len` counts `payload`: 12 = `0C 00`.
3. CRC-16/XMODEM of the payload = `0x21E1`, little-endian `E1 21`.
4. Cleartext span covered by the XOR (payload + crc, 14 bytes): `1B 05 08 00 00 00 10 00 6A 39 57 64 E1 21`
   Key bytes 0 to 13: `16 6C 14 E6 2E 91 0D 40 21 35 D5 40 13 03`
   XOR result: `0D 69 1C E6 2E 91 1D 40 4B 0C 82 24 F2 22`
5. Frame on the wire (20 bytes):
   `AB CD 0C 00 0D 69 1C E6 2E 91 1D 40 4B 0C 82 24 F2 22 DC BA`

**Reply.** A synthetic reply carrying a 16-byte record whose first four bytes are 146.520 MHz in 10 Hz units (14652000 = `60 92 DF 00`); the other bytes are arbitrary. Built the way the radio does it, with the CRC field set so it decodes to `FF FF`.

Wire (32 bytes):
`AB CD 18 00 0A 69 00 E6 2E 91 1D 40 41 A7 0A 40 13 03 E9 80 16 6C 14 E6 26 91 0D 40 DE CA DC BA`

1. Resync: first two bytes are `AB CD`, the header.
2. `len` = `18 00` = 24, so 24 + 2 (crc) + 2 (footer) = 28 more bytes.
3. Footer check: last two bytes `DC BA`.
4. Undo XOR over the 26 covered bytes:
   `1C 05 14 00 00 00 10 00 60 92 DF 00 00 00 00 00 00 00 00 00 08 00 00 00 | FF FF`
5. `verifyChecksum` is false, so `FF FF` is accepted. (The real CRC of that payload would be `0x047D`; with verification on, this frame would be rejected, which is why the option exists.)
6. `expect` against the payload: `1C 05` literal; `$length:u16le+4` = 16 + 4 = 20 = `14 00`; `$address` = `00 00`; `$length` = `10`; `00`; `$data` = the 16 bytes `60 92 DF 00 ... 08 00 00 00`, copied to the memory buffer at 0x0000.

For a write of those 16 bytes at 0x0000 the payload is `1D 05 18 00 00 00 10 00 6A 39 57 64` + data (`$length:u16le+8` = 24 = `18 00`) and the frame is
`AB CD 1C 00 0B 69 0C E6 2E 91 1D 40 4B 0C 82 24 73 91 36 80 16 6C 14 E6 2E 91 0D 40 29 35 D5 40 17 25 DC BA`.

## Changes by repository

### ham-radio-api

- [`src/radio/protocol.ts`](https://github.com/springfield-ham-radio/ham-radio-api/blob/main/src/radio/protocol.ts): add `RadioFraming`, `RadioFrameField` (`const` / `length` / `payload` / `checksum`), `RadioChecksumAlgorithm`, `RadioFrameTransform`, `RadioFrameDecode`, `RadioExtract`, `RadioRetry`, `RadioFailWhen`, `RadioWriteVerify`; add `RadioExpectPrefix` to `RadioExpect`; add `framed?`, `extract?`, `retry?`, `failWhen?` to `RadioExchange`; add `framed?`, `retry?` to `RadioReadStep.read`; add `framed?`, `retry?`, `verify?`, `alignment?` to `RadioWriteStep.write`; document typed placeholders on `RadioByteToken`.
- [`src/radio/radio.ts`](https://github.com/springfield-ham-radio/ham-radio-api/blob/main/src/radio/radio.ts): add `framing?`, `session?`, `firmware?` to `Radio`.
- [`src/radio/memory-config.ts`](https://github.com/springfield-ham-radio/ham-radio-api/blob/main/src/radio/memory-config.ts): add `protect?: (RadioMemorySegment & { reason?: string })[]`.
- [`src/radio/id.ts`](https://github.com/springfield-ham-radio/ham-radio-api/blob/main/src/radio/id.ts): add optional `family?: string`.
- [`src/radio/driver.ts`](https://github.com/springfield-ham-radio/ham-radio-api/blob/main/src/radio/driver.ts): add an optional fourth argument `options?: { verify?: boolean }` to `writeRadio`. `getLastSessionInfo()` can stay on the concrete `@springfield/ham-radio-driver` class, or be added as an optional method on the interface so other implementers are not forced to provide it.
- Minor **18.8.0** (additive types; shipped as ham-radio-api v18.8.0 / PR 47). New configs set `"minApiVersion": "18.8.0"` so older HamBench builds refuse them at install time ([ADR 0005](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0005-module-distribution-github-catalog.md)).

### ham-radio-utils

- [`src/schemas/radio-protocol-schema.json`](https://github.com/springfield-ham-radio/ham-radio-utils/blob/main/src/schemas/radio-protocol-schema.json): new top-level properties `framing`, `session`, `firmware`; new definitions `framing`, `frameField`, `checksumAlgorithm`, `frameTransform`, `firmwareRule`, `extract`, `retry`, `failWhen`, `writeVerify`; extend `exchangeStep`, `readStep`, `writeStep`, `expect`; extend `byteToken` with the pattern `^\$(address|block|chunkSize|length|session|var\.[A-Za-z0-9_]+)(:(u8|u16le|u16be|u24le|u24be|u32le|u32be))?([+-][0-9]+)?$`; add `memoryConfig.protect`.
- Lint (`protocol-lint.ts`, chained in `validateRadioProtocol`): exactly one `payload` field; every layout must include a `length` field; every `counts` and `covers` id exists; layout `const` bytes and XOR `key` entries must be literal bytes; `prefix` expect and `failWhen.prefix` must be literal bytes; `$session` requires `session` (including in `onError` cleanup); `firmware.variable` must be produced by an `extract` on an exchange before the first memory step in each non-empty `readMemory` / `writeMemory`; `prefix` expect requires config `framing`; regex+`semver` requires `(?<version>…)` in the pattern; no planned write chunk (after `skip`) overlaps `protect`; with `alignment` > 1, chunk start and length must be multiples of it. CRC preset names and widths are enforced by JSON Schema; the driver additionally rejects CRC widths that are not whole bytes and runs catalogue `check` self-tests when `check` is set on a custom CRC.

### ham-radio-driver

- New `src/framing/`:
  - `checksums.ts`: one table-free Rocksoft CRC (width 8 to 32), `sum8`, `xor8`, the preset table, self-test against check values.
  - `transforms.ts`: `xor` with `keyStart`.
  - `frame-codec.ts`: `createFrameCodec(framing)` returning `encode(payload): Uint8Array` and an incremental `decoder.push(bytes)` that yields `{ payload, raw }` or an error.
  - `frame-reader.ts`: `readFrameWithResidue` in [`src/framing/frame-reader.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/framing/frame-reader.ts), built on [`port-receive-residue.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/port-receive-residue.ts).
  - `createFrameCodec` validates at build time: duplicate field ids, exactly one `payload`, a required `length` field, whole-byte CRC width, and optional catalogue `check` on custom CRC (it does not validate `counts`/`covers` ids — lint does).
- [`src/utils/protocol-operations.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/protocol-operations.ts): in `SendReceiveOperation.sendData`, wrap the result of `resolveSendTokens` with `context.frameCodec.encode` when framing applies; in `ProtocolOperationTemplate.execute`, use `readFrame` instead of `readFixedLengthWithResidue` / `startReadUntilDelimiter` when framing applies; `handleData` receives the decoded payload. Keep `lastSentData` / `lastReceivedData` as decoded payloads and set `lastSentFrame` to the raw wire bytes sent (no `lastReceivedFrame` in v3.9.0). Apply `failWhen` and `retry` here.
- [`src/utils/token-utils.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/token-utils.ts): parse typed placeholders in `resolvePlaceholder`; add `$session` and `$var.*`; range-check instead of `& 0xff` for typed tokens.
- [`src/utils/expect-matcher.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/expect-matcher.ts): widths for typed tokens in `getExpectedLength`, `matchExpect`, `extractExpectData`; add the `prefix` form; new `applyExtracts`.
- New `src/utils/firmware-gate.ts`: evaluate `firmware.match` (prefix, exact, regex, regex + semver). Add the [`semver`](https://www.npmjs.com/package/semver) package (ISC) as a `ham-radio-driver` dependency (decided Dec 4 2026; do not write a built-in comparator). Build `FirmwareMismatchError`.
- [`src/utils/ensure-session.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/ensure-session.ts): `ensureSession` builds `frameCodec` and session token when missing.
- [`src/protocol-interpreter.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/protocol-interpreter.ts): `ensureSession` at start; `buildWriteChunkPlans` before step 0 when writing; `runFirmwareGateIfNeeded` immediately before the first memory step; empty `writeMemory` throws `ReadOnlyDriverError`; write mismatch throws through `rethrowAfterCleanup`; read `warn` records mismatch in `sessionInfo`.
- [`src/protocol-context.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/protocol-context.ts): add `frameCodec?`, `frameDecoder?`, `sessionToken?`, `sessionInfo?`, `verifyEnabled?`, `pendingOperation?`.
- [`src/radio-driver.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/radio-driver.ts): calls `ensureSession` then `ProtocolInterpreter.executeProtocol`; copies `sessionInfo` to `getLastSessionInfo()` in `finally`. Concrete `writeRadio(..., options = {})` sets `verifyEnabled`.
- [`src/executors/exchange-executor.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/executors/exchange-executor.ts): stores extracts via `applyExtracts`.
- [`src/executors/read-executor.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/executors/read-executor.ts): per-chunk retry.
- [`src/utils/write-plan.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/write-plan.ts): `buildWriteChunkPlans` refuses `protect` overlap and `alignment` violations before any write step.
- [`src/executors/write-executor.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/executors/write-executor.ts): per-chunk verify when `verifyEnabled` is not false and the step has `verify`; per-chunk retry.
- [`src/utils/protocol-on-error.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/protocol-on-error.ts): cleanup exchanges use the codec unless `framed: false`.
- [`src/executors/registry.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/executors/registry.ts): no change. No new step type.

### ham-radio-registry, radio-module-catalog, ham-radio-ui

- `RadioModuleCatalogEntry` in `src/types/module-catalog.ts`: optional `family` and `firmware` (`{ label, match }`). These fields must be added in four places or they never reach the UI (tested Dec 4 2026; see [Q9](#q9-catalog-fields-family-and-firmware)):
  1. The return whitelist in `validateModuleEntry` in [`ham-radio-registry/src/catalog/module-catalog.ts`](https://github.com/springfield-ham-radio/ham-radio-registry/blob/main/src/catalog/module-catalog.ts) (published 2.2.0 is the same).
  2. [`radio-module-catalog/catalog.schema.json`](https://github.com/springfield-ham-radio/radio-module-catalog/blob/main/catalog.schema.json) (`additionalProperties: false` on each module) and `MODULE_KEY_ORDER` in `scripts/update-catalog.mjs`.
  3. `buildCatalogEntry` in `pack-release-zip.mjs` (and `configFromZip` if the sync should copy them from the zip).
  4. HamBench listing and grouping. After (1), `parseModuleCatalog` will keep the fields. Until then, the existing `applyCatalogTrustFields` pattern in [`app/utils/driver-trust-badge.ts`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/app/utils/driver-trust-badge.ts) could copy them back from the raw catalog JSON, the way it already restores `tier`, `publisher` and `deprecated`.
- [`ConfigRegistry`](https://github.com/springfield-ham-radio/ham-radio-registry/blob/main/src/registry/config-registry.ts) (workspace scanning) resolves `$ref` only for `settingsSchema`, `channelSchema` and `memoryMap`. `hydrateRadioConfig` (catalog installs) already resolves `$ref` anywhere. Either teach `ConfigRegistry` the generic walk or inline `framing` in each config.
- HamBench (follow-up): show `FirmwareMismatchError` with the reported version and the driver's label; offer installed or catalog siblings in the same `family` whose `firmware.match` accepts the reported value; mark warn-mode images session read-only (`writeMemory: []` configs already throw `ReadOnlyDriverError` in v3.9.0); group catalog rows by `family`. Honour the write-verify preference on every write path (see [Write verify](#4-supporting-pieces)).

## ADR 0009 fit: several firmware configs for one radio

ADR 0009 says one catalog row, one zip, one install directory and one uninstall unit per radio, and HamBench refuses a zip that does not hold exactly one `configs/*.json`. It also says why UV-5R and UV-5RE Plus share a row: they share one config. The unit is really the config.

| Option | What it means | Verdict |
| --- | --- | --- |
| **A. One catalog row per firmware config** | `quansheng-uvk5-stock`, `quansheng-uvk5-egzumer`, `quansheng-uvk1-f4hwn-v7` are separate `id.model`s, zips and installs. Optional `id.family` groups them. | **Proposed.** No change to the one-config-per-zip rule. |
| B. One zip with several configs, engine picks one by firmware | A probe step reads the version, then the driver switches config. | Rejected for now: breaks "exactly one `configs/*.json`", needs install and uninstall changes, and a bad pick writes the wrong layout. |
| C. One config with several memory maps keyed by firmware | Codec selects a map from the captured version. | Rejected for now: one config, one map is assumed through the registry and codec; bigger change for no user gain over A. |

Under option A:

- Planned package `radio-module-quansheng` (from `radio-module-template`), three `configs/*.json` sharing `src/shared/quansheng-k5-framing.json` and the hello step via `$ref`. A framing change bumps all three config versions ([ADR 0006](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0006-per-driver-config-semver.md)) and emits three zips, as ADR 0009 already describes for shared files.
- Catalog: three rows. With the optional `family` and `firmware` fields, HamBench shows one "Quansheng UV-K5 / K1" heading with a firmware column ("Stock 2.01.x", "egzumer", "F4HWN 7.0.x").
- Choosing the wrong one is safe: the gate refuses writes and the error says which sibling matches. A "detect firmware" button can come later: it needs only the shared hello step, and the captured value is matched against each sibling's `firmware.match` without another round trip to the radio.
- A firmware family that changes layout between releases (F4HWN) gets a new model id (`quansheng-uvk1-f4hwn-v8`), not a major bump of the previous config (decided Dec 4 2026). The v7 config stays installable for radios still on that layout.

## Options considered

**Per-radio TypeScript framing code.** Rejected by [ADR 0004](https://github.com/springfield-ham-radio/ham-radio-docs/blob/main/docs/developer/adr/0004-radio-modules-json-only.md): modules are JSON only.

**A named frame codec per protocol (`"framing": "quansheng-k5"`) built into the driver.** Simpler JSON, but every new radio family needs a driver release and ties the engine to one vendor's format. Rejected in favour of the declarative layout. A built-in preset that expands to the same layout JSON stays possible later.

**New step types (`framedExchange`, `framedRead`, `framedWrite`).** Rejected: framing is a property of the link, not of one step, and duplicating every step type would split executors and schema for no gain.

**Checking the firmware in HamBench (UI) instead of the engine.** Rejected: a CLI or test harness using `ham-radio-driver` directly would write without the check.

**Declarative framing at config level, typed placeholders, firmware gate in the interpreter.** Accepted (proposed).

## Consequences

- Every frame byte that is not payload is described once per config, not in every step. Existing configs are untouched: no `framing`, untyped placeholders, no `firmware`.
- The DSL can express Quansheng UV-K5 and should cover simpler framed links (CI-V terminators, trailing sum8). Icom IC-2730A (#60) still needs reserved pieces (unsolicited frame stream, high-bit encoding); this record does not claim to cover it.
- Writes to radios with a `firmware` rule cannot happen on an unrecognised firmware. Reads still work and produce a read-only image.
- One more catalog row per firmware family. Operators see a firmware column instead of a single model row.
- `minApiVersion` rises for configs using these features; older HamBench builds will not install them.
- The UI logger (and, later, the sniffer) can show both payload and raw frame. Sniffer frame decoding is after phase 3 (decided Dec 4 2026), not part of the framing core.

## Test plan

**Unit vectors (ham-radio-driver, `test/unit/framing/*.test.ts`).** CI runs `yarn test:unit` only. Every expected value is computed from the facts table, never copied from another project's tests.

- Checksums: each preset against its catalogue check value for `"123456789"` (table above), plus empty input; a custom CRC object equal to `crc16-xmodem`; reject a custom CRC whose `check` does not match.
- XOR: key restart at span start, wrap past 16 bytes, `keyStart: "frame"`.
- Codec, Quansheng layout: encode hello (`14 05 04 00 6A 39 57 64` to `AB CD 08 00 02 69 10 E6 44 A8 5A 24 B9 A9 DC BA`), reboot (`AB CD 04 00 CB 69 14 E6 5B EB DC BA`), read 0x0E70/0x60 (`AB CD 0C 00 0D 69 1C E6 5E 9F 6D 40 4B 0C 82 24 EA E5 DC BA`), and the worked read and write frames above; decode the worked reply; reject a wrong footer, a length above `maxFrameBytes`, a bad CRC when `verifyChecksum` is true.
- Decoder streaming: frame split across many `push` calls (1 byte at a time); junk before the header with `resync: "header"`; two frames in one chunk (the second stays as residue); echo dropping.
- Typed tokens: `u16le+8` at chunk 16, 80, 96, 128; out-of-range values throw; untyped tokens give byte-identical output to ham-radio-driver 3.8.2 for the UV-5R and TH-D74 wake/identify exchanges (`test/unit/legacy-wire-bytes.test.ts`).
- Firmware gate: prefix, exact, regex, regex + semver (`7.0.0` in, `7.1.0` and `6.9.9` out); missing extract throws `FirmwareCaptureMissingError`; write mismatch runs `onError` steps and sends no memory command; read warn completes.
- Protect and alignment: a plan touching 0x0F30 or 0x1D00 is refused before any send; an 81-byte chunk with `alignment: 8` is refused.
- Write verify option: with a `verify` block, a write with the option omitted or `true` re-reads and compares; `options.verify === false` does not send the verify frames.

**Mock-serial transcript tests.** The driver tests already run protocols against a fake port. Add a small fake Quansheng radio built from the same facts: decode a frame, check the session token, answer hello with a configurable version string, serve reads from an 8 KB buffer, apply writes in 8-byte units, return `FF FF` CRCs, drop frames with a wrong token or CRC (silently, as the radio is described to). Transcripts:

1. Full read: hello, 64 reads of 128 bytes; buffer equals the fake EEPROM.
2. Write on `k5_2.01.23`: only channels, attributes and names change; 0x0F30 to 0x0F3F and 0x1D00 up untouched; verify passes; reboot sent last.
3. Write on `EGZUMER v0.22` with the stock config: refused before the first write frame; error names the version.
4. Read on the wrong firmware: completes with a mismatch notice.
5. Fake drops the first hello: retry succeeds on the second.
6. Fake answers in bootloader mode (`18 05`): clear `failWhen` message.
7. Fake corrupts one written byte: verify stops with that address.
8. Regression: UV-5R and TH-D74 legacy wire-byte tests unchanged (`test/integration/` exists but is not gated in CI).

**Hardware (phase 2, Bryan's radio, own captures).** Read with HamBench, compare with a read by an independent tool for the same radio, write one channel, read back, restore the backup. Capture the hello reply on each firmware Bryan flashes, to fill in the `firmware.match` values marked unverified above. Those captures become the committed fixtures.

## Decisions (4 December 2026)

Bryan answered the open questions as follows. Body sections above were updated to match.

2. **Stock prefix.** Accept `k5_2.01.*` (prefix `k5_2.01.`) for both read and write. Widen the prefix only after more stock version strings have been seen.
3. **CI-V address fields.** Skipped for now. Stays deferred until a real CI-V radio is available. Interim approach: treat destination and controller addresses as payload bytes, with only `FE FE` / `FD` in the layout.
4. **Named framings.** One `framing` object per config now. Named `framings` only when a radio needs them.
5. **F4HWN versioning.** A new model id per layout range (for example `quansheng-uvk1-f4hwn-v8`), not a major bump of the previous config.
6. **Session info.** Add a non-breaking `getLastSessionInfo()` on `RadioDriver`. The `readRadio` signature stays `Promise<Uint8Array>`.
7. **Semver.** Add the `semver` package as a `ham-radio-driver` dependency. Do not write a built-in comparator.
8. **Write verify.** A user toggle in HamBench. **Assumption, which Bryan can flip: the default is ON.** The toggle is global, in Preferences → Backups, and is passed to `writeRadio` as `options.verify`, which overrides whether the config's `verify` recipe is run. See [Write verify](#4-supporting-pieces).
9. **Catalog fields `family` and `firmware`.** Answered by tests the same day; see below. They are not silently preserved today. Shipping them needs coordinated changes in the registry, the catalog schema, pack/sync scripts and HamBench.
11. **Sniffer decoding.** Comes later, after phase 3 (stock read-only on hardware). It is not part of the framing core.

### Q9: catalog fields `family` and `firmware`

Registry `validateModuleEntry` accepts `family` and `firmware` on a catalog entry but `parseModuleCatalog` whitelists keys and drops them unless the registry is extended. [`radio-module-catalog/catalog.schema.json`](https://github.com/springfield-ham-radio/radio-module-catalog/blob/main/catalog.schema.json) rejects those properties today (`additionalProperties: false`). `MODULE_KEY_ORDER` in [`scripts/update-catalog.mjs`](https://github.com/springfield-ham-radio/radio-module-catalog/blob/main/scripts/update-catalog.mjs) and `buildCatalogEntry` in `pack-release-zip.mjs` do not copy them from module zips. HamBench must restore or preserve them (today only `tier`, `publisher`, and `deprecated` are copied from raw catalog JSON via `applyCatalogTrustFields`). Shipping grouped catalog rows needs coordinated changes in ham-radio-registry, radio-module-catalog, pack/sync scripts, and ham-radio-ui.


## Still open

1. Version strings for egzumer and F4HWN v7 are unverified. They have to come from a hello captured on Bryan's radio before those configs ship.
3. CI-V reply address swap: deferred until a real CI-V radio is available. The interim design treats addresses as payload (see the CI-V example above).
10. The behaviour facts sourced from firmware reading (session rule, 6 s timeout, 8-byte units, 0x80 maximum) should be confirmed on hardware. If any is wrong, only the config changes, not this design.

## Phased implementation

1. **Framing core** (api, utils, driver, docs). Types and schema for `framing`, typed placeholders and `prefix`; `src/framing/*` with tests under `test/unit/framing/`; codec wired into `sendData` and `execute`; unit vectors; legacy wire-byte regression. Shipped: api **18.8.0**, utils **4.23.0**, driver **3.9.0**.
2. **Gate and safety.** `extract`, `session`, `firmware`, `protect`, `alignment`, `retry`, `failWhen`, `verify`; interpreter hook; `FirmwareMismatchError`; `getLastSessionInfo()`; `writeRadio` options; mock Quansheng transcripts (`test/unit/quansheng/`). **HamBench follow-up:** mismatch UI, session read-only after read `warn`, write-verify preference (default on — not shipped in v3.9.0).
3. **Planned `radio-module-quansheng`, stock config, read only.** Config, memory map (needs the codec items listed in the Quansheng note: integer scale, split tone fields, attribute array), Bryan's own captures as fixtures. Hardware read test. Sniffer frame decoding may start after this phase, not before.
4. **Stock writes**, channels, attributes and names only, after the phase-2 hardware checks. Catalog `family` and `firmware` fields (registry whitelist, catalog schema, pack/sync, HamBench grouping); grouped catalog rows.
5. **egzumer and F4HWN v7 configs**, each after capturing its hello on a real radio. Then a "detect firmware" button in HamBench. A later F4HWN layout is a new model id.
6. **Second framed radio** (CI-V or Icom #60) to prove the design generalises and to reopen Q3 with a real radio.