# ADR 0014: Protocol framing layer and firmware gate

- **Status:** Proposed
- **Date:** 2026-12-04
- **Related:** [ADR 0002](./0002-protocol-dsl.md) (Protocol DSL), [ADR 0004](./0004-radio-modules-json-only.md) (JSON only), [ADR 0006](./0006-per-driver-config-semver.md) (config semver), [ADR 0007](./0007-mit-license-no-chirp-code.md) (MIT, no CHIRP code), [ADR 0009](./0009-per-radio-modules.md) (one package per radio), [ADR 0011](./0011-protocol-onerror.md) (`onError`), [ham-radio-ui#60](https://github.com/springfield-ham-radio/ham-radio-ui/issues/60) (Icom IC-2730A)

## Context

[ADR 0002](./0002-protocol-dsl.md) defines clone and CAT workflows as JSON step arrays interpreted by [ham-radio-driver](https://github.com/springfield-ham-radio/ham-radio-driver). Most shipped drivers (Baofeng UV-5R, Kenwood TH-D74, TH-F6, TM-D710A) send and receive **raw bytes** on the wire: fixed headers, delimiter-terminated CAT lines, or chunk templates with `$address` / `$data`.

A growing class of radios wraps memory traffic in a **framed binary protocol** with length fields, checksums, session tokens, and sometimes XOR obfuscation. The first Springfield target is the Quansheng UV-K5 stock firmware programming protocol (internal note, not published). That work also needs a **firmware gate** so third-party images (for example EGZUMER) are refused before any write frame is sent, while stock mismatches can still be read with a warning.

Code paths below were read in local checkouts on Dec 4 2026: ham-radio-driver 3.8.2, ham-radio-api 18.7.0, ham-radio-utils 4.22.0. Shipped implementations: ham-radio-driver v3.9.0, ham-radio-api v18.8.0, ham-radio-utils v4.23.0.

Cross-repo motivation: [ham-radio-ui#60](https://github.com/springfield-ham-radio/ham-radio-ui/issues/60) (Icom IC-2730A) and the Quansheng UV-K5 read-only beta driver. Memory-map extensions for Quansheng channel records (integer scale, split tone bindings) remain governed by [ADR 0003](./0003-memory-map-dsl.md); channel `specials` for scan edges stay in [ADR 0013](./0013-memory-map-special-channels.md).

Authoritative field reference after this ADR lands: [Protocol DSL](../protocols/dsl.md) (to be extended). Schema: [`radio-protocol-schema.json`](https://github.com/springfield-ham-radio/ham-radio-utils/blob/main/src/schemas/radio-protocol-schema.json).

### Quansheng framing (motivating example)

Wire layout used throughout this ADR’s examples (Quansheng UV-K5 programming protocol):

| Field | Role |
| --- | --- |
| `header` | Constant `AB CD` |
| `len` | Little-endian u16; value counts **payload** byte length (optional `adjust` on other radios) |
| `payload` | Command or memory body; placeholders (`$session`, `$address`, `$data`, …) expand here on send/expect |
| `crc` | CRC-16/XMODEM over `payload`, little-endian on wire |
| `footer` | Constant `DC BA` |

**Transform:** XOR every byte in `payload` and `crc` with a repeating 16-byte key (`0x16 0x6C` × 8) after checksum on encode and before checksum verify on decode (`stage` defaults to `afterChecksum`; `beforeChecksum` stays undocumented until a radio needs it).

**Decode options** on the config’s `framing.decode`:

- `verifyChecksum` — when `false`, accept frames even if CRC does not match catalogue expectations (Quansheng replies often use `FF FF` as CRC).
- `resync: "header"` — scan for the header after garbage or partial reads.
- `maxFrameBytes` — upper bound on the **decoded payload span** (the integer in the `length` field), not the entire wire frame including header, CRC, footer, or XOR expansion.
- `discardEcho` — drop a frame whose payload equals the last sent payload (cable echo).

**Session:** Four-byte token, random per `readMemory` / `writeMemory` run unless the config fixes `session.token.value`. The token is sent inside framed payloads and must match on every subsequent frame until `session.idleTimeoutMs` (for example 6000 ms) expires without an accepted reply.

**Firmware hello:** An initial exchange returns an ASCII firmware string (for example `k5_2.01.23`) extracted from the framed reply payload. The gate compares that string to `firmware.match` before the first `read`, `write`, `catRead`, or `catWrite` step.

### Checksum presets

The framing layer supports named presets (validated against the string `"123456789"`):

| Preset | Check (hex) |
| --- | --- |
| `crc16-xmodem` | `31C3` |
| `crc16-ibm-3740` | `29B1` |
| `crc16-kermit` | `2189` |
| `crc16-modbus` | `4B37` |
| `crc16-arc` | `BB3D` |
| `crc8-smbus` | `F4` |
| `sum8` | `DD` |
| `xor8` | `31` |

Custom CRC parameters use Rocksoft-style `width`, `poly`, `init`, `refIn`, `refOut`, `xorOut`, with optional `check` hex string verified at codec build time. **`width` must be a whole number of bytes** (8, 16, 24, or 32 bits in the schema; lint rejects widths not divisible by 8). `sum8` may set `complement: "ones" | "twos"`.

## Decision

Extend the protocol DSL and driver interpreter with optional **framing**, **session**, **firmware gate**, typed **byte placeholders**, **extract** on exchanges, **retry** / **failWhen**, and write-time **verify**, **alignment**, and **protect** ranges. All fields are optional; configs without them behave as today.

### Release order and versions

| Repo | Release | Notes |
| --- | --- | --- |
| ham-radio-api | minor **18.8.0** | Types: `RadioFraming`, `RadioSession`, `RadioFirmwareRule`, `RadioExtract`, `RadioExpectPrefix`, `RadioWriteOptions`, `RadioSessionInfo`, extended steps |
| ham-radio-utils | minor **4.23.0** | Schema + `protocol-lint.ts`; depends on api **^18.8.0** |
| ham-radio-driver | minor **3.9.0** | Frame codec, placeholders, gate, write planner; depends on api **^18.8.0** |
| ham-radio-docs | none | This ADR + DSL updates |
| radio-module-quansheng | config **1.0.0** | Read-only beta; `minApiVersion` **18.8.0** |

New driver configs set `"minApiVersion": "18.8.0"` — the first api release that includes framing types and `RadioExpectPrefix` (ham-radio-api PR 47 / v18.8.0). Per-config `version` follows [ADR 0006](./0006-per-driver-config-semver.md); new radios start at **`1.0.0`**.

HamBench must bump **api, utils, and driver together**. `minApiVersion` only gates schema fields; behavior lives in the driver. An app build with a new api and an old driver would parse `framing` and silently ignore it.

### Types (ham-radio-api)

Sketches (see `src/radio/protocol.ts`, `src/radio/radio.ts`, `src/radio/driver.ts`, `src/radio/session-info.ts`):

```ts
export type RadioIntegerType = "u8" | "u16le" | "u16be" | "u24le" | "u24be" | "u32le" | "u32be";

export interface RadioExpectPrefix { prefix: RadioByteToken[] }
export type RadioExpect =
  | RadioByteToken
  | RadioByteToken[]
  | RadioExpectBytes
  | RadioExpectUntil
  | RadioExpectPrefix;

export interface RadioCrcParameters {
  width: 8 | 16 | 24 | 32;
  poly: string;
  init: string;
  refIn: boolean;
  refOut: boolean;
  xorOut: string;
  check?: string;
}

export type RadioFrameField =
  | { id: string; type: "const"; bytes: RadioByteToken[] }
  | { id: string; type: "length"; size: 1 | 2 | 3 | 4; endianness?: "little" | "big"; counts: string[]; adjust?: number }
  | { id: string; type: "payload" }
  | {
      id: string;
      type: "checksum";
      algorithm: RadioChecksumPreset | { crc: RadioCrcParameters } | { sum8: { complement?: "ones" | "twos" } };
      endianness?: "little" | "big";
      covers: string[];
    };

export interface RadioFrameTransformXor {
  type: "xor";
  covers: string[];
  key: RadioByteToken[];
  keyStart?: "span" | "frame";
}

export interface RadioFrameDecode {
  verifyChecksum?: boolean;
  resync?: "header" | "none";
  maxFrameBytes?: number;
  discardEcho?: boolean;
}

export interface RadioFraming {
  layout: RadioFrameField[];
  transforms?: RadioFrameTransformXor[];
  decode?: RadioFrameDecode;
}

export interface RadioSession {
  token: { length: number; value: "random" | RadioByteToken[] };
  idleTimeoutMs?: number;
}

export interface RadioExtract {
  offset: number;
  length?: number;
  type: "ascii" | "bytes" | "hex" | RadioIntegerType;
  trim?: "nul";
}

export interface RadioRetry {
  attempts: number;
  delayMs?: number;
  on?: ("timeout" | "mismatch")[];
}

export interface RadioFailWhen {
  prefix: RadioByteToken[];
  message: string;
}

export interface RadioWriteVerify {
  send: RadioByteToken[];
  expect: RadioExpect;
  timeout?: number;
}

export type RadioFirmwareMatch =
  | { exact: string[] }
  | { prefix: string | string[] }
  | { regex: string; semver?: string };

export interface RadioFirmwareRule {
  variable: string;
  label: string;
  match: RadioFirmwareMatch;
  onMismatch?: { write?: "refuse"; read?: "refuse" | "warn" | "allow" };
  message?: string;
}

export interface RadioProtectedRange {
  startAddress: number;
  endAddress: number;
  reason?: string;
}

export interface RadioWriteOptions {
  verify?: boolean;
}

export interface RadioSessionInfo {
  operation: "readMemory" | "writeMemory";
  completed: boolean;
  extracts: Record<string, string | number | number[]>;
  firmware?: {
    variable: string;
    value?: string;
    label: string;
    matched: boolean;
    action: "pass" | "allow" | "warn" | "refuse";
  };
  verify?: { enabled: boolean; chunksVerified: number };
}
```

**Additions to existing types:**

- `Radio`: optional `framing?`, `session?`, `firmware?`.
- `RadioId`: optional `family?` for future catalog grouping (engine ignores it).
- `RadioMemoryConfig`: optional `protect?: RadioProtectedRange[]`.
- `RadioExchange` (top-level / `exchangeStep`): optional `framed?`, `extract?: Record<string, RadioExtract>`, `retry?`, `failWhen?`. Nested `protocolExchangeStep` used for `read.ack` and `onError` **omits** `extract`, `retry`, and `failWhen`.
- `RadioReadStep.read` / `RadioWriteStep.write`: optional `framed?`, `retry?`; write adds `verify?`, `alignment?`.
- `RadioDriver.writeRadio(path, memory, progress, options: RadioWriteOptions = {})` — default empty object preserves `writeRadio.length === 3` for callers that introspect arity.
- `RadioDriver.getLastSessionInfo?(): RadioSessionInfo | undefined` — populated from protocol context in `finally` so failures still expose firmware / extract state.

**Naming:** Exchange-step payload slicing uses **`extract`**, not `capture`, matching schema and `RadioExtract`. The `firmware.variable` string names the extract key. TH-D74’s top-level sniffer **`capture`** (address list ignored by comparison) is unrelated.

Update TSDoc on `RadioByteToken` to document the placeholder grammar (see below).

### Byte placeholders (`byteToken`)

Schema pattern (literals that do not start with `$` remain plain strings or integers 0–255):

- `$data`
- `$session` — no type suffix
- `^\$(address|block|chunkSize|length)(:(u8|u16le|u16be|u24le|u24be|u32le|u32be))?([+-][0-9]+)?$`
- `^\$var\.[A-Za-z0-9_]+(:(u8|u16le|u16be|u24le|u24be|u32le|u32be))?$`

**Resolution rules (driver):**

- Untyped `$address`, `$block`, `$chunkSize`, `$length` keep legacy `& 0xff` per-byte behavior on send.
- Typed tokens encode fixed widths; out-of-range values throw.
- `$var.name` is valid only after an exchange with `extract` stored the value in context (also mirrored in `sessionInfo.extracts`).
- `$session` requires `session` on the radio config.

**`$length` in `expect`:**

- **Untyped** `$length` in an expect pattern: read the width from the reply at that position, then size the following `$data` span; it is **not** compared to the outgoing chunk length.
- **Typed** `$length` (for example `$length:u16le+8`): read the integer, apply the optional offset (`+8` / `-n`), use the result as the `$data` byte count. If a later **untyped** `$length` in the same pattern yields a different length, treat as mismatch.

Framed token-array expects must consume the **entire** decoded payload (no trailing slack).

**`prefix` expect:** `{ "prefix": [ …tokens ] }` matches the start of a framed payload; lint allows this only when the config defines `framing` (without framing, prefix has no defined length).

### Framing execution (ham-radio-driver)

**Codec** (`src/framing/`): `createFrameCodec(framing)` returns `encode(payload)` and an incremental `decoder.push(bytes)`. Runtime validates layout (single `payload` field, known `covers` / `counts` ids) even when configs skip utils lint.

**Per-step `framed` flag:** Default **true** when `radio.framing` is present; set `framed: false` to send/receive raw bytes on that step (for example legacy cleanup in `onError`).

**Send path:** Expand placeholders into payload bytes, run transforms (XOR), append checksum and constants.

**Receive path:** Resync, enforce `maxFrameBytes` on the length field’s payload span, optionally verify checksum, invert transforms, match `expect` / `failWhen` on the payload.

**Retry:** On `read`, `write`, and top-level `exchange` steps when `retry` is set. Clear serial residue before each re-send; honor `delayMs` and cancellation; stop retrying once `session.idleTimeoutMs` elapses since the last **accepted** reply (radio left programming mode). Lint warns when `attempts × (timeout + delayMs)` exceeds `idleTimeoutMs`.

**`failWhen`:** Before `matchExpect`, if the payload starts with a listed prefix, throw `KnownFailureReplyError` with the configured message (Quansheng bootloader reply `18 05` is configured this way; same XOR framing is assumed but unverified on hardware).

### Session and interpreter setup

**`ProtocolInterpreter.ensureSession(context, protocol)`** runs at the start of `executeProtocol`:

- Build `frameCodec` and session token once per context when `framing` / `session` are defined and not already on the context (chained read-then-write on one port keeps one token).
- Validate **all** write-step chunk plans against `memoryConfig.protect` and per-step `alignment` **before step 0** (required when a config has multiple `write` steps).
- Run the firmware gate immediately before the first `read`, `write`, `catRead`, or `catWrite` step.

Do **not** rely on `RadioDriver.readRadio` / `writeRadio` alone for session setup. HamBench’s **pre-write backup** path constructs a protocol context and enters the write phase at the first `write` step, skipping hello exchanges. Session and codec setup must live in the interpreter; `getLastSessionInfo()` reads `context.sessionInfo` copied in `RadioDriver`’s `finally`.

The gate accepts an extract performed during an earlier read on the **same** context (backup-then-write without re-hello).

**Firmware gate:**

| `match` kind | Behavior |
| --- | --- |
| `exact` | String equals one listed value |
| `prefix` | String starts with any listed prefix |
| `regex` | Full match; optional `semver` range against named `version` capture group |

`onMismatch.write` is schema-limited to **`refuse`**. Read side: `refuse`, `warn`, or `allow`. Missing extract before the gate throws `FirmwareCaptureMissingError`; write refuse throws `FirmwareMismatchError` (stable `code` for UI). Read `warn` completes the operation and records mismatch in `sessionInfo`.

**Empty `writeMemory`:** Refuse with `ReadOnlyDriverError` (behaviour change for `[]`; no shipped config used empty write lists).

**Read-only UX (HamBench follow-up, not driver-only):** On firmware read `warn`, the driver still returns the image and mismatch metadata. The app must treat that image as **session read-only** (disable write / restore for that load), not only consult `capabilities.memoryWrite` in the driver editor. `capabilities.memoryWrite: false` remains the declared contract for read-only modules.

**`onError` cleanup:** Exchanges run framed when `framing` is defined unless the cleanup step sets `framed: false` ([ADR 0011](./0011-protocol-onerror.md)).

### Write safety

- **`memoryConfig.protect`:** Inclusive EEPROM ranges never written; overlap with any write segment or chunk plan is rejected before any write frame (lint + driver `write-plan.ts`).
- **`write.alignment`:** Every chunk start address and chunk length must be a multiple of `alignment` (Quansheng phase 4 uses `8`).
- **`write.verify`:** Optional per-step template; HamBench passes `writeRadio(…, { verify })` with user preference default **on** (`verify` omitted or `true` re-reads after each chunk; `false` skips verify frames). Mismatch throws `WriteVerifyError` with address. Verify counts as part of the chunk’s single progress unit.

### Example config (Quansheng UV-K5 stock, read-only beta)

Illustrative excerpt; full module ships in `radio-module-quansheng`. Segments are **disjoint** and tile 8192 bytes (0–8191); the packed image size equals the sum of segment spans.

| Segment | Addresses (decimal, inclusive) |
| --- | --- |
| `channels` | 0–3423 |
| `attributes` | 3424–3631 |
| `settings` | 3632–3919 |
| `names` | 3920–7119 |
| `misc` | 7120–7423 |
| `calibration` | 7424–8191 |

```json
{
  "id": {
    "manufacturer": "Quansheng",
    "model": "quansheng-uvk5-stock",
    "name": "UV-K5 (stock firmware)",
    "family": "quansheng-uvk5"
  },
  "version": "1.0.0",
  "minApiVersion": "18.8.0",
  "description": "Read-only beta for stock firmware 2.01.x",
  "capabilities": { "memoryWrite": false },
  "framing": {
    "layout": [
      { "id": "header", "type": "const", "bytes": ["0xAB", "0xCD"] },
      { "id": "len", "type": "length", "size": 2, "endianness": "little", "counts": ["payload"] },
      { "id": "payload", "type": "payload" },
      {
        "id": "crc",
        "type": "checksum",
        "algorithm": "crc16-xmodem",
        "endianness": "little",
        "covers": ["payload"]
      },
      { "id": "footer", "type": "const", "bytes": ["0xDC", "0xBA"] }
    ],
    "transforms": [
      {
        "type": "xor",
        "covers": ["payload", "crc"],
        "key": [
          "0x16",
          "0x6C",
          "0x14",
          "0xE6",
          "0x2E",
          "0x91",
          "0x0D",
          "0x40",
          "0x21",
          "0x35",
          "0xD5",
          "0x40",
          "0x13",
          "0x03",
          "0xE9",
          "0x80"
        ]
      }
    ],
    "decode": {
      "verifyChecksum": false,
      "resync": "header",
      "maxFrameBytes": 256,
      "discardEcho": true
    }
  },
  "session": {
    "token": { "length": 4, "value": "random" },
    "idleTimeoutMs": 6000
  },
  "firmware": {
    "variable": "firmwareVersion",
    "label": "Stock UV-K5 2.01.x",
    "match": { "prefix": "k5_2.01." },
    "onMismatch": { "write": "refuse", "read": "warn" }
  },
  "serialConfig": { "baudRate": 38400 },
  "memoryConfig": {
    "chunkSize": 128,
    "addressSize": 2,
    "addressEndianness": "little",
    "segments": {
      "channels": { "startAddress": 0, "endAddress": 3423 },
      "attributes": { "startAddress": 3424, "endAddress": 3631 },
      "settings": { "startAddress": 3632, "endAddress": 3919 },
      "names": { "startAddress": 3920, "endAddress": 7119 },
      "misc": { "startAddress": 7120, "endAddress": 7423 },
      "calibration": { "startAddress": 7424, "endAddress": 8191 }
    },
    "protect": [
      { "startAddress": 3888, "endAddress": 3903, "reason": "AES key" },
      { "startAddress": 7424, "endAddress": 8191, "reason": "Calibration / tail" }
    ]
  },
  "settingsSchema": {
    "model": "quansheng-uvk5-stock",
    "settingsSchema": { "$ref": "./schemas/settings.json" },
    "channelSchema": { "$ref": "./schemas/channel.json" }
  },
  "readMemory": [
    {
      "description": "Hello and firmware version",
      "send": ["0x14", "0x05", "0x04", "0x00", "$session"],
      "expect": { "prefix": ["0x15", "0x05"] },
      "extract": {
        "firmwareVersion": { "offset": 4, "length": 16, "type": "ascii", "trim": "nul" }
      },
      "retry": { "attempts": 5, "delayMs": 200, "on": ["timeout", "mismatch"] },
      "failWhen": [
        {
          "prefix": ["0x18", "0x05"],
          "message": "Radio reported bootloader mode (18 05); power-cycle and retry"
        }
      ]
    },
    {
      "description": "Read full EEPROM image",
      "read": {
        "segments": [
          "channels",
          "attributes",
          "settings",
          "names",
          "misc",
          "calibration"
        ],
        "send": ["0x1B", "0x05", "0x08", "0x00", "$address", "$length", "0x00", "$session"],
        "expect": ["0x1C", "0x05", "$length:u16le+4", "$address", "$length", "0x00", "$data"],
        "retry": { "attempts": 3, "delayMs": 100, "on": ["timeout"] }
      }
    }
  ],
  "writeMemory": []
}
```

Phase 3 deliberately ships `writeMemory: []` and read-only capabilities. Phase 4 adds aligned write steps, reboot exchange, and catalog publication.

### Schema and lint (ham-radio-utils)

Extend `radio-protocol-schema.json` and chain `protocol-lint.ts` into `validateRadioProtocol` alongside existing checks (for example baud membership).

**Lint highlights:**

- Exactly one `payload` field; unique field ids; every `counts` / `covers` reference resolves.
- After a `length` field, only fixed-size or counted fields follow; layouts without `length` must end with `const` or rely on framed expect sizing.
- Custom CRC `width` divisible by 8; known preset names only.
- `prefix` expects only when `framing` is present; `$session` requires `session`; `$var.*` requires prior `extract`.
- `firmware.variable` must be produced by an `extract` on an exchange **before** the first memory step in each non-empty `readMemory` / `writeMemory`.
- Regex + `semver` requires a named `version` capture and a valid range string.
- No write segment overlaps `protect`; alignment divisibility.
- Retry budget vs `idleTimeoutMs` warning.

Keep `escape`, `interByteTimeout`, and XOR `stage: beforeChecksum` out of the published schema until a radio needs them.

Regression: protocol sections of existing MIT configs (`baofeng-uv5r`, Kenwood trio, template `example-radio`) must still validate.

### Driver errors

Export stable classes from ham-radio-driver (`FirmwareMismatchError`, `FirmwareCaptureMissingError`, `ProtectedRangeWriteError`, `WriteAlignmentError`, `WriteVerifyError`, `KnownFailureReplyError`, `FrameDecodeError`, `ReadOnlyDriverError`) with `name` and `code`. HamBench should prefer `code` over `instanceof` when loading mixed bundles.

### Tests

CI runs **unit** tests only (`test:unit`). Framing tests live under `test/unit/framing/`:

- `checksums.test.ts` — preset catalogue vectors, empty input, custom CRC with `check`, invalid `check` rejected.
- `transforms.test.ts` — XOR span restart, wrap past key length, `keyStart: "frame"`.
- `frame-codec.test.ts` — encode hello / reboot / memory frames; decode worked reply; streaming, resync, echo discard, oversize length rejection.

Additional unit coverage: typed placeholders, firmware gate modes, write planner (protect + alignment), verify option, mock Quansheng transcripts (`test/unit/quansheng/`), empty `writeMemory`, `getLastSessionInfo` after success and failure. Golden-byte regression ensures untyped tokens match ham-radio-driver 3.8.2 on Baofeng and Kenwood fixtures.

Integration fixtures under `test/integration/` are not gated in CI; do not document them as required CI paths.

### Catalog and registry (phase 4)

Publishing multiple firmware-specific configs for one hardware family needs coordinated changes outside this ADR’s code PRs:

- **ham-radio-registry** — whitelist and types for catalog `family` and per-entry `firmware` metadata.
- **ham-radio-utils** — `catalog.schema.json`, module pack/sync key order, validation scripts.
- **ham-radio-ui** — HamBench grouping and trust fields when applying catalog entries.

Until those ship, beta delivery uses local zips per [ADR 0010](./0010-local-beta-driver-zips.md) without a catalog row.

### HamBench prerequisites

Before hardware read validation:

1. Pass `framing`, `session`, `firmware`, and `capabilities` through loaded-radio conversion and driver editor import/compile (today a fixed key list drops them).
2. Surface `FirmwareMismatchError` with reported version and driver label.
3. After read `warn`, mark the loaded image read-only for the session; hide write actions when `capabilities.memoryWrite` is false.
4. Wire write-verify preference to all write entry points (`writeRadio`, menu capture write, chained pre-write backup).

## Options considered

**Per-radio TypeScript codecs.** Rejected ([ADR 0004](./0004-radio-modules-json-only.md)).

**Framing as opaque `pack` on CAT steps.** Rejected; clone framing is not CAT line oriented ([ADR 0002](./0002-protocol-dsl.md)).

**Session setup only in `RadioDriver`.** Rejected; pre-write backup bypasses driver hello.

**Overlapping memory segments in examples.** Rejected; driver image size is the **sum** of segment spans — overlaps double-count bytes.

**`minApiVersion` 19.x.** Rejected; all schema and type changes are additive minors.

**Rename step field `capture`.** Rejected; collides with TH-D74 sniffer `capture` and api now ships `extract`.

**Compare untyped `$length` in expect to chunk length only.** Rejected; framed protocols carry length inside the payload; typed offset form handles Quansheng read replies.

## Consequences

- New streamed-framed radios ship as coordinated api **18.8.0**, utils **4.23.0**, driver **3.9.0** releases before module JSON.
- Protocol editor and docs must track `radio-protocol-schema.json` and `protocol-lint.ts`, not executor internals.
- Quansheng phase 3 is read-only; write alignment, verify, and shared `$ref` framing files arrive in phase 4 with memory-map encoding for attributes.
- [ADR 0002](./0002-protocol-dsl.md) remains the umbrella; this ADR is the extension for framing, session, extract, firmware gate, and write-safety fields.
- Community modules using only legacy raw-byte steps require no changes.

## References

- [ADR 0002: Protocol DSL](./0002-protocol-dsl.md)
- [ADR 0006: Per-driver config semver](./0006-per-driver-config-semver.md)
- [ADR 0010: Local beta driver zips](./0010-local-beta-driver-zips.md)
- [ADR 0011: Protocol onError](./0011-protocol-onerror.md)
- [ADR 0013: Memory-map special channels](./0013-memory-map-special-channels.md)
- Quansheng UV-K5 programming protocol (internal note, not published)