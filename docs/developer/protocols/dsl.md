# Protocol DSL

The Protocol DSL is a JSON language for clone-style radio I/O: send bytes on a serial port and wait for a reply. A generic driver interprets the steps. Radio modules ship the protocol in their config instead of writing per-radio driver code.

## Mental model

Two kinds of steps:

1. **Exchange** — send bytes, wait for a reply (handshake, ACK).
2. **Chunk loop** — repeat an exchange across a memory segment (download or upload).

`endAddress` in `memoryConfig.segments` is **inclusive**. A range `0–6143` is 6144 bytes.

## Root fields

Protocol steps live on the radio config next to serial and memory settings:

```json
{
  "id": {
    "model": "baofeng-uv5r",
    "name": "Baofeng UV-5R",
    "manufacturer": "Baofeng"
  },
  "version": "1.0.0",
  "description": "Baofeng UV-5R radio configuration",
  "serialConfig": {
    "baudRate": 9600,
    "dataBits": 8,
    "stopBits": 1,
    "parity": "none"
  },
  "memoryConfig": {
    "chunkSize": 64,
    "addressSize": 2,
    "addressEndianness": "big",
    "segments": {
      "channels": { "startAddress": 0, "endAddress": 6143 },
      "settings": { "startAddress": 7872, "endAddress": 8191 }
    }
  },
  "readMemory": [],
  "writeMemory": [],
  "onError": {
    "readMemory": [],
    "writeMemory": []
  }
}
```

`onError` is optional. Omit it or leave a key as `[]` for no cleanup (see [onError](#onerror) below).

Optional link-layer fields shipped in ham-radio-api **18.8.0**, ham-radio-utils **4.26.0**, and ham-radio-driver **3.10.1**. Set `minApiVersion` to **18.8.0** so HamBench's install check and the utils validator accept the config (HamBench may bundle API **18.9.1** or newer):

| Field | Meaning |
| --- | --- |
| `framing` | Wrap every `send` and unwrap every reply (see [Framing](#framing)) |
| `session` | Session token emitted as `$session` for the whole read or write run |
| `firmware` | Compare an extracted firmware string before the first memory step (see [Firmware gate](#firmware-gate)) |

`addressSize` and `addressEndianness` control how `$address` is encoded on the wire.

`serialConfig.baudRate` is the default speed used to **open** the programming port. Radios that accept more than one PC/COM baud list them as `serialConfig.baudRates` (the default must be one of those values). HamBench shows a baud selector on import and write in that case. Mid-session changes still use a protocol step with `setBaudRate` (for example TH-D74 clone transfers at 57600 after `0M PROGRAM`).

## Exchange

An exchange has optional `send`, optional `expect`, optional `setBaudRate`, optional `delay` (milliseconds to wait after `send`, before waiting on `expect`), and optional `description` / `timeout` (milliseconds, default 5000). At least one of `send`, `expect`, or `setBaudRate` is required.

```json
{
  "description": "Send magic number",
  "send": ["0x50", "0xBB", "0xFF", "0x20", "0x12", "0x07", "0x25"],
  "expect": "0x06"
}
```

Kenwood TH-D74 clone mode enters programming at 9600 baud then transfers at 57600:

```json
{
  "description": "Switch to clone baud",
  "setBaudRate": 57600
}
```

Omit `expect` to send without waiting. Omit `send` to wait for inbound data first.

Top-level exchanges (not `read.ack` or `onError` cleanup) may also set:

| Field | Meaning |
| --- | --- |
| `extract` | Copy slices of the **decoded** reply payload (or the raw reply when the step is not framed) into `var.<name>` for the rest of the session. In an array `expect` that includes `$data`, `extract` runs on the matched `$data` span. See [Firmware gate](#firmware-gate). |
| `retry` | See [Retry and failWhen](#retry-and-failwhen). |
| `failWhen` | See [Retry and failWhen](#retry-and-failwhen). |
| `framed` | When `false`, send/receive raw bytes for this step even if the config defines `framing` |

### Byte tokens

In `send` and `expect` arrays:

| Token | Meaning |
| --- | --- |
| `6` | Literal byte 0–255 |
| `"0x50"` | Hex literal |
| `"S"` | Single-character ASCII opcode |
| `"$address"` | Current chunk **byte** address (`addressSize` + `addressEndianness`) |
| `"$block"` | Current chunk **index** (`floor(byteAddress / chunkSize)`), same width/endianness as `$address`. Kenwood TH-D74 clone headers use this. |
| `"$chunkSize"` | Current chunk size as one byte, or typed width (see below) |
| `"$length"` | Current chunk length as one byte, or typed width |
| `"$data"` | Chunk payload (read/write) |
| `"$session"` | Session token bytes from `session.token` (no type suffix) |
| `"$var.<name>"` | Bytes extracted earlier by `extract`, or an integer with a type suffix. `ascii` / `hex` extracts expand as text bytes; a bare integer `$var` without a type suffix throws on send. |

**Typed placeholders** — optional `:type` and signed offset on `$address`, `$block`, `$chunkSize`, and `$length`:

`$<name>[:<type>][+<n>|-<n>]` where `type` is `u8`, `u16le`, `u16be`, `u24le`, `u24be`, `u32le`, or `u32be`.

Examples: `$length:u16le+8` (chunk length plus 8, two little-endian bytes), `$address:u24le`. Untyped `$length` / `$chunkSize` stay one byte; untyped `$address` still uses `memoryConfig.addressSize` and `addressEndianness`. Values that do not fit the type are errors (not silently truncated).

JSON cannot use `0x50` as a number. Prefer `"0x50"` or `"S"` over decimal `80` / `83` (decimal strings like `"80"` are not parsed as numbers; `"6"` is ASCII `0x36`, not byte `6`).

### Expect

`expect` is overloaded by shape — there is no `type` field.

| Author writes | Meaning |
| --- | --- |
| `6` or `"0x06"` | Exact 1-byte match (ACK) |
| `[6, 0]` or `["0x06", "0x00"]` | Exact multi-byte match |
| `{ "bytes": 8 }` | Any 8 bytes (radio ID, opaque blob) |
| `{ "until": "0x0D" }` | Read until delimiter byte; delimiter is not included (Kenwood CAT CR) |
| `{ "prefix": ["0x15", "0x05"] }` | Decoded payload must start with these **literal** tokens (no placeholders); total payload length comes from the frame reader (**framed** configs only) |
| `["X", "$address", "$length", "$data"]` | Pattern match: literals must match; `$…` are slots |

`$length` in `expect` sizes `$data` from the reply. A **typed** `$length` reads its full width and **subtracts** the offset to size `$data` (a reply of `14 00` with `$length:u16le+4` gives 16 data bytes). If no `$length` appears before `$data` in a **chunked** `read` or `write` step, `$data` uses the current chunk size.

**Chunked read/write.** An **untyped** `$length` in `read.expect` or `write.send`/`expect` reads one byte and sets the `$data` length from that byte. If a typed `$length` came earlier in the same pattern, the untyped byte must equal that value's low byte (it is not compared to the planned chunk length), and `$data` is then sized from the untyped byte.

**Top-level unframed exchange.** On a top-level `exchange` (not inside `read.ack` or `onError`) with `"framed": false` or no config framing, when `expect` is a literal prefix followed by a single untyped `"$length"` and `"$data"` last — for example `["V", "0x01", "$length", "$data"]` — the driver reads through the length byte, verifies the literals, then reads exactly that many bytes for `$data` under the same step `timeout`. Bytes received after `$data` stay as residue. See [ADR 0002](/developer/adr/0002-protocol-dsl.md#amendment-variable-length-unframed-exchange-replies-2026-12-29). Configs that use this handshake shape must set `minApiVersion` to **18.14.0** or the api version that first contains it; `protocolLintErrors()` enforces the floor. Requires ham-radio-driver **3.11.0** or the version that first implements it.

```json
{
  "description": "Firmware id (example)",
  "send": ["0x56"],
  "expect": ["V", "0x01", "$length", "$data"],
  "framed": false,
  "extract": {
    "fwLabel": { "offset": 0, "length": 12, "type": "ascii" }
  }
}
```

## Chunked read

`read` repeats the exchange for every chunk in the named segments. `$data` in `expect` is stored in the memory buffer. Optional `read.retry` and `read.framed` apply to the main read exchange (defaults: no retry; inherit config framing unless `framed: false`). Optional `ack` is a second exchange after each chunk. `ack` inherits `retry` from the read step. It inherits `framed` unless the ack sets `framed`. Optional `delay` is milliseconds to wait after each accepted chunk, including after `ack` (Kenwood TM-D710A clone at 57600 needs this so the next read does not outrun the radio).

Optional `ready` is a byte added to the front of the next chunk when `ack.expect` times out. Give that ack a short `timeout`. Firmware that replies in time keeps the plain frame. Firmware that stays silent is not held until it sends an error byte; the next chunk is read with `ready` in front of `expect`.

```json
{
  "description": "Read memory",
  "read": {
    "segments": ["channels", "settings"],
    "send": ["S", "$address", "$chunkSize"],
    "expect": ["X", "$address", "$length", "$data"],
    "delay": 100,
    "ack": {
      "send": ["0x06"],
      "expect": "0x06"
    }
  }
}
```

## Chunked write

`write` repeats the exchange for every chunk. `$data` in `send` emits the current chunk from the memory buffer.

Optional fields:

| Field | Meaning |
| --- | --- |
| `chunkSize` | Override `memoryConfig.chunkSize` for this write |
| `delay` | Milliseconds to wait after the chunk exchange; when `verify` is set, verify runs after this `delay` |
| `skip` | Inclusive radio-address ranges that must not be uploaded per step (silent chunk drop) |
| `alignment` | Chunk start address and length must both be multiples of this value. A bad chunk throws `WriteAlignmentError` when the write plan is built |
| `verify` | After the chunk exchange and the write step `delay`, optional re-read `send`/`expect` to compare `$data`. Inherits `framed` and `retry` from the write step. A mismatch throws `WriteVerifyError`. See [Write guards](#write-guards) |
| `retry` | Per-chunk retry policy (same shape as on exchanges) |
| `framed` | When `false`, raw bytes for this step |

Config-level `memoryConfig.protect` lists inclusive EEPROM ranges that must **never** be written. Unlike `skip`, a planned chunk that touches a protected byte throws `ProtectedRangeWriteError` and refuses the whole write before any frame. Reads are unaffected so backups still include calibration.

Every `write` step in `writeMemory` is planned before step 0 runs; `protect` and `alignment` apply to that plan.

`$length` is the current payload size. Use it on write when the block size may differ from the read chunk size.

```json
{
  "description": "Write memory",
  "write": {
    "segments": ["channels", "settings"],
    "chunkSize": 16,
    "delay": 50,
    "skip": [
      { "startAddress": 3312, "endAddress": 3327 },
      { "startAddress": 3568, "endAddress": 3583 }
    ],
    "send": ["X", "$address", "$length", "$data"],
    "expect": "0x06"
  }
}
```

## Live CAT memory (`catRead` / `catWrite`)

Clone dumps EEPROM in chunks. Some radios program memories with CAT commands instead. Those steps use `catRead` / `catWrite` rather than `read` / `write`.

The payload is a `RadioCatMemoryConfig`:

| Field | Meaning |
| --- | --- |
| `segment` | Memory-map segment that holds channel records |
| `count` | How many logical channels to read or write |
| `recordSize` | Bytes per channel in the logical image |
| `pack` | Command packer (`"kenwood-th-f6"` for TH-F6 `MR` / `MW` / `MNA`) |
| `indexWidth` | Optional width of the channel index on the wire |
| `emptyByte` | Optional empty-slot marker |
| `timeout` | Optional timeout in milliseconds |
| `interCommandDelayMs` | Optional pause between CAT commands |

The TH-F6 handshake is ordinary exchanges (`ID`, `AI 0`). Memories then loop per channel: `catRead` issues `MR` / `MNA`; `catWrite` issues `MW` / `MNA`. The memory map is a **logical** image for the codec, not a clone dump.

HamBench still uses a separate `cat` block (and `capabilities.liveControl`) for the live VFO page. That is independent of `catRead` / `catWrite`.

## `onError`

After a step in `readMemory` or `writeMemory` fails, or the operator cancels, the driver may run a separate list of **exchange** steps from `onError.readMemory` or `onError.writeMemory`. Cleanup does not run on success (the normal last-step `E` is enough). It is skipped when the serial port is already closed. Failures inside cleanup are logged and ignored; the original error is rethrown. The whole list is capped at **1500 ms**.

Each cleanup step uses the port’s current baud unless the step sets `setBaudRate`. Use literals only (`"E"`, baud numbers); do not use `$address`, `$block`, or `$data` in cleanup lists. Nested `read`, `write`, `catRead`, and `catWrite` are not allowed in `onError`.

Kenwood **TM-D710A** (clone stays at open baud):

```json
"onError": {
  "readMemory": [
    {
      "description": "Leave programming mode after error",
      "send": ["E"]
    }
  ],
  "writeMemory": [
    {
      "description": "Leave programming mode after error",
      "send": ["E"]
    }
  ]
}
```

Kenwood **TH-D74** forces clone baud before `E` so the radio sees exit even when failure happens after `0M PROGRAM` but before the success-path baud switch:

```json
"onError": {
  "readMemory": [
    { "description": "Match clone baud for exit", "setBaudRate": 57600 },
    { "description": "Leave programming mode after error", "send": ["E"] }
  ],
  "writeMemory": [
    { "description": "Match clone baud for exit", "setBaudRate": 57600 },
    { "description": "Leave programming mode after error", "send": ["E"] }
  ]
}
```

TH-F6 and other live-CAT radios omit `onError`. Contract details: [ADR 0011](/developer/adr/0011-protocol-onerror.md). Requires ham-radio-api **18.3.0** and ham-radio-driver **3.6.0**.

## Baofeng UV-5R

### Read

```json
{
  "readMemory": [
    {
      "description": "Send magic number",
      "send": ["0x50", "0xBB", "0xFF", "0x20", "0x12", "0x07", "0x25"],
      "expect": "0x06"
    },
    {
      "description": "Get radio identifier",
      "send": ["0x02"],
      "expect": { "bytes": 8 }
    },
    {
      "description": "Begin clone operation",
      "send": ["0x06"],
      "expect": "0x06"
    },
    {
      "description": "Read memory",
      "read": {
        "segments": ["channels", "settings"],
        "send": ["S", "$address", "$chunkSize"],
        "expect": ["X", "$address", "$length", "$data"],
        "delay": 50,
        "ready": "0x06",
        "ack": {
          "send": ["0x06"],
          "expect": "0x06",
          "timeout": 50
        }
      }
    }
  ]
}
```

### Write

Chirp's UV-5R upload (`_ident_radio` then `_send_block`) is the same handshake as read, then 16-byte `X` blocks. Two 16-byte calibration holes in the main block are not written (`0x0CF0–0x0CFF` and `0x0DF0–0x0DFF`). Each block waits 50ms after the radio ACKs.

```json
{
  "writeMemory": [
    {
      "description": "Send magic number",
      "send": ["0x50", "0xBB", "0xFF", "0x20", "0x12", "0x07", "0x25"],
      "expect": "0x06"
    },
    {
      "description": "Get radio identifier",
      "send": ["0x02"],
      "expect": { "bytes": 8 }
    },
    {
      "description": "Begin clone operation",
      "send": ["0x06"],
      "expect": "0x06"
    },
    {
      "description": "Write memory",
      "write": {
        "segments": ["channels", "settings"],
        "chunkSize": 16,
        "delay": 50,
        "skip": [
          { "startAddress": 3312, "endAddress": 3327 },
          { "startAddress": 3568, "endAddress": 3583 }
        ],
        "send": ["X", "$address", "$length", "$data"],
        "expect": "0x06"
      }
    }
  ]
}
```

Handshake is three exchanges. Memory transfer is one `read` (64-byte `S` blocks) or `write` (16-byte `X` blocks) over both segments.

## Kenwood TH-D74 (clone mode)

The TH-D74 is a 256-byte block clone, not a Baofeng-style `S`/`X` dump:

1. ASCII `0M PROGRAM\r` at 9600 baud; radio replies `0M\r`.
2. Switch to 57600 baud (`setBaudRate` with no `expect`).
3. Read: send `R` + `$block` + `0x0000`, expect `W` + `$block` + `0x0000` + 256 data bytes, then ACK `0x06`/`0x06`.
4. Write: send `W` + `$block` + `0x0000` + 256 data bytes, expect `0x06`. Skip the last two blocks.
5. Send `E` to leave programming mode.

Enable `serialConfig.rtscts` (hardware flow control). macOS USB CDC needs it.

`$block` is the chunk index (`0, 1, 2, …`), not the byte address. A 2-byte big-endian `$address` at byte 256 would be `0x0100` (block 256) instead of `0x0001` (block 1).

## Kenwood TM-D710A (clone mode)

The TM-D710A stays at 9600 baud and addresses blocks by **byte address**, not block index:

1. ASCII `ID\r`; radio replies `ID TM-D710\r` (not `TM-D710G`).
2. ASCII `0M PROGRAM\r`; radio replies `0M\r`.
3. Read: send `R` + `$address` + `$chunkSize`, expect `W` + `$address` + `$chunkSize` + data, then ACK `0x06`/`0x06`. `$chunkSize` as one byte is `0` for a 256-byte block.
4. Write: send `W` + `$address` + `$chunkSize` + data, expect `0x06`.
5. Do not clone radio block `0x7F` (`0x7F00–0x7FFF`). After the 256-byte image, read/write `0xFEF0` (16 bytes) and `0xFF00` (144 bytes).
6. Send `E` to leave programming mode.

Connect to the PC port on the TX/RX body, not the control-head Com port. Hardware flow control is off.

This layout is not the TM-D710G clone image.

## Framing

When `framing` is set, steps describe the **payload** only. The driver wraps `send` bytes and unwraps replies with a declarative layout:

| Layout `type` | Role |
| --- | --- |
| `const` | Fixed bytes (`bytes` token array) |
| `length` | `size` (1–4), `endianness` (default `little`), `counts` (field ids), optional `adjust`. Omit `length` for **footer-delimited** layouts (header `const`, `payload`, footer `const`) — supported in utils **4.26.0** codec and lint; live serial framing in the driver ships in **3.11.0** |
| `payload` | Exactly one payload field — step `send` / `expect` |
| `checksum` | `algorithm`, `covers`, `endianness` (little-endian bytes unless `big`) computed on the cleartext, before XOR |

Optional `transforms` are `xor` only: a repeating `key`, `covers` (field ids), and `keyStart` (`span` by default; `frame` indexes the key from the start of the frame). Encode fills length and checksum, then applies XOR. Decode undoes XOR, then checks the checksum. A bad header, length, checksum, or a frame larger than `maxFrameBytes` is a `FrameDecodeError`.

`decode` options:

| Decode option | Default | Meaning |
| --- | --- | --- |
| `verifyChecksum` | `true` | `false` accepts a reply whose checksum does not match |
| `resync` | `"header"` | Scan for the layout `const` with id `header`, otherwise the first `const` field, after garbage |
| `maxFrameBytes` | none | Reject a frame whose **total** size (all layout fields) exceeds this; checked on decode and encode |
| `discardEcho` | `false` | Drop a received frame whose raw bytes equal the last frame sent |

Checksum **presets** are `crc16-xmodem`, `crc16-ibm-3740`, `crc16-kermit`, `crc16-modbus`, `crc16-arc`, `crc8-smbus`, `sum8`, and `xor8`. A **custom** algorithm is `{ "crc": { width, poly, init, refIn, refOut, xorOut, check? } }` (Rocksoft parameters) or `{ "sum8": { "complement": "ones" | "twos" } }`. The `"sum8"` preset is shorthand for `{ "sum8": {} }`. When `check` is set on a custom `crc`, utils **4.26.0** self-tests the implementation against that catalogue value at load (encode always computes the checksum on send).

`framing` applies to exchanges, `read`, `write`, and `onError` unless a step sets `"framed": false` (wake-up bytes, baud probes).

## Session and extract

```json
"session": {
  "token": { "length": 4, "value": "random" },
  "idleTimeoutMs": 6000
}
```

`session.token.value` may be `"random"` or a fixed byte array. `$session` expands to those token bytes for the whole `readMemory` or `writeMemory` run. The driver creates the frame codec and the token in `ensureSession`; a context that already has them is reused. `idleTimeoutMs` is not a per-byte parser timeout: before each exchange attempt the driver throws `ProgrammingModeIdleError` when the gap since session start, or since the last accepted reply, exceeds that window.

On an exchange, optional `extract` copies slices of the **decoded** reply payload (or the raw reply when the step is not framed) into `var.<name>` for later placeholders and the firmware gate:

```json
"extract": {
  "firmwareVersion": { "offset": 4, "length": 16, "type": "ascii", "trim": "nul" }
}
```

`extract` types are `ascii`, `hex`, `bytes`, or an integer width from the typed-placeholder set. `trim: "nul"` strips trailing NULs on `ascii` extracts. Omit `length` to take from `offset` through the end of the payload. In an array `expect` that includes `$data`, `extract` runs on the matched `$data` span. Values are also copied into `RadioSessionInfo.extracts` for `getLastSessionInfo()`.

Do not confuse exchange `extract` with the TH-D74 top-level `capture` list used by sniffer comparison — that field is unrelated.

## Retry and failWhen

`retry` re-sends the **same** request bytes (idempotent handshakes and reads; avoid retry on side-effecting writes unless the radio tolerates duplicates):

```json
"retry": { "attempts": 3, "delayMs": 50, "on": ["timeout", "mismatch"] }
```

`attempts` is the total tries including the first (utils lint rejects values above **10**). `on` defaults to `["timeout", "mismatch"]`; a `FrameDecodeError` counts as `mismatch`. Optional `delayMs` waits before each retry. Each attempt clears the receive buffer and the frame decoder, then sends again. When the last attempt fails, the original error is rethrown unchanged.

`failWhen` is an array of fast-fail rules checked **before** `expect` on the decoded payload (framed or raw). Matching prefixes never retry:

```json
"failWhen": [
  { "prefix": ["0x18", "0x05"], "message": "The radio is in firmware update mode." }
]
```

`prefix` is **literal bytes only**. A match throws `KnownFailureReplyError` with `message`. Firmware refusal, write-guard errors, cancel, and a closed port are never retried either.

## Firmware gate

Config-level **rule** (after an earlier step `extract`s `firmware.variable`):

```json
"firmware": {
  "variable": "firmwareVersion",
  "label": "Quansheng stock firmware 2.01.x",
  "match": { "prefix": "k5_2.01." },
  "onMismatch": { "write": "refuse", "read": "warn" },
  "message": "This driver is for Quansheng stock firmware 2.01.x. The radio reports {value}."
}
```

`match` may be `{ "exact": ["…"] }`, `{ "prefix": "…" }` or a list of prefixes, or `{ "regex": "…", "semver": ">=7.0.0 <7.1.0" }`. `regex` must match the **whole** captured string. With `semver`, the `version` named group (or the first capture) is **normalised** first (numeric segments, leading zeros stripped, so `2.01.31` becomes `2.1.31`) before the semver range check. The gate runs just before the first `read`, `write`, `catRead`, or `catWrite` step in the operation.

- Write mismatch always throws `FirmwareMismatchError` (uses `message` with `{value}`); `onError` cleanup runs.
- Read **`warn`** (default when `onMismatch.read` is omitted) completes, logs a warning, and records the outcome in `getLastSessionInfo().firmware`. HamBench ([ui#374](https://github.com/springfield-ham-radio/ham-radio-ui/pull/374)) shows a session-only read-only banner, disables writes for that session, and uses progress title **"Unsupported firmware"** on refusal.
- `refuse` throws on read; `allow` continues silently.
- Missing extract for `firmware.variable` throws `FirmwareCaptureMissingError`.
- Empty `writeMemory: []` throws `ReadOnlyDriverError` (`READ_ONLY_DRIVER`) before any write step.

Configs that use `framing`, `session`, `firmware`, `protect`, or step `extract` / `retry` / `failWhen` / `framed` / `verify` / `alignment` must set `minApiVersion` to at least **18.8.0**; utils **4.26.0** rejects lower values. Omit `firmware` for no gate.

## Write guards

**Protected ranges** — `memoryConfig.protect` lists inclusive EEPROM ranges that must never be uploaded (unlike write `skip`, which silently drops chunks). A planned chunk that touches a protected byte throws `ProtectedRangeWriteError` before any step runs.

**Alignment** — per-write-step `alignment` requires chunk start and length to be multiples of that value; otherwise `WriteAlignmentError` when the write plan is built.

**Verify** — per-write-step optional re-read after each chunk:

```json
"verify": {
  "send": ["0x1B", "0x05", "0x08", "0x00", "$address", "$length", "0x00", "$session"],
  "expect": ["0x1C", "0x05", "$length:u16le+4", "$address", "$length", "0x00", "$data"]
}
```

The driver runs verify when the step defines `verify` and `writeRadio` was not called with `{ verify: false }`. HamBench Preferences → Backups **"Verify writes (read back each block)"** (default **on**) passes that flag as `options.verify`. A mismatch throws `WriteVerifyError`. For each chunk: write exchange, then the write step `delay`, then the verify re-read (using the write step's `framed` and `retry`).

## Quansheng UV-K5 (stock, framed sketch)

Sketch; not a shipped config. Disjoint segments tile 8192 bytes. Set `minApiVersion` to **18.8.0**.

```json
{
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
        "key": ["0x16", "0x6C", "0x14", "0xE6", "0x2E", "0x91", "0x0D", "0x40", "0x21", "0x35", "0xD5", "0x40", "0x13", "0x03", "0xE9", "0x80"]
      }
    ],
    "decode": { "verifyChecksum": false, "resync": "header", "maxFrameBytes": 256 }
  },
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
      "channels": { "startAddress": 0, "endAddress": 3423 },
      "attributes": { "startAddress": 3424, "endAddress": 3631 },
      "settings": { "startAddress": 3632, "endAddress": 3919 },
      "names": { "startAddress": 3920, "endAddress": 7119 },
      "misc": { "startAddress": 7120, "endAddress": 7423 },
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
      "extract": {
        "firmwareVersion": { "offset": 4, "length": 16, "type": "ascii", "trim": "nul" }
      },
      "failWhen": [
        {
          "prefix": ["0x18", "0x05"],
          "message": "The radio is in firmware update mode. Turn it off and on normally, then try again."
        }
      ]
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
        "send": ["0x1B", "0x05", "0x08", "0x00", "$address", "$length", "0x00", "$session"],
        "expect": ["0x1C", "0x05", "$length:u16le+4", "$address", "$length", "0x00", "$data"]
      }
    }
  ]
}
```

This sketch is not a shipped catalog module. See [ADR 0014](/developer/adr/0014-protocol-framing-firmware-gate.md) for release history and remaining driver work (footer-delimited serial framing in **3.11.0**).

## Execution

The driver walks `readMemory` or `writeMemory` in order:

1. On write, build the chunk plan (`protect`, `alignment`) before any step. Create the frame codec when `framing` is set and the session token when `session` is set. Run the firmware gate just before the first `read`, `write`, `catRead`, or `catWrite`.
2. Resolve `$` placeholders and hex/ASCII tokens into a payload; encode framing when applicable.
3. Write bytes to the serial port; wait for framed or raw `expect` (timeout, optional `retry` / `failWhen`).
4. For `read` / `write`, repeat per chunk and update progress within that step.
5. For `catRead` / `catWrite`, repeat per channel using the named packer.

JSON Schema for the language lives in `@springfield/ham-radio-utils` (`radio-protocol-schema.json`). Types live in `@springfield/ham-radio-api` (`RadioProtocolStep`).
