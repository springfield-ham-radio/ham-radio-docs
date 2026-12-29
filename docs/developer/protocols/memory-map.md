# Memory-Map DSL

The Memory-Map DSL is a JSON language for radio EEPROM *layout*: which bytes become which settings and channels. A generic codec in `@springfield/ham-radio-utils` decode/encodes it. Radio modules ship a map next to the [Protocol DSL](./dsl) so a new radio can expose settings and channels **without a TypeScript decoder**.

## Mental model

| Layer | Responsibility |
| --- | --- |
| Protocol DSL | Serial handshake + chunked read/write of named segments |
| Memory-Map DSL | Bytes in the image → nested bag (and back) |
| Channel bindings | Project channel structs into portable `RadioChannel` + slot `settings` |

Addresses in the map are **radio EEPROM addresses**, not Chirp image offsets. When a map sets `pageTable`, struct `seek` and `countFrom` use **logical** addresses in the remapped buffer instead; see [Paged flash](#paged-flash).

## Chirp image vs radio address

Chirp UV-5R images prefix **8 ident bytes**. Chirp `MEM_FORMAT` `#seekto` values are image offsets.

```
radioAddress = chirpImageOffset - 8
```

Examples:

| Struct | Chirp image | Radio address |
| --- | --- | --- |
| Channel records | `0x0008` | `0x0000` |
| Channel names | `0x1008` | `0x1000` |
| User settings | `0x0E28` | `0x0E20` |
| Power-on message | `0x1828` | `0x1EE0` (in aux segment) |

Do not copy Chirp source (GPL-2). Re-express the layout and menu enumerations as JSON.

## Packed vs sparse buffers

The driver **packs** segments (channels then settings) into a contiguous buffer. The engine maps radio address → buffer offset using `memoryConfig.segments` order.

- Main-block addresses (`0x0E20`) stay at the same offset in a packed buffer.
- Aux addresses (`0x1EC0+`) land in the packed tail: `6144 + (addr - 7872)` for UV-5R.

A sparse buffer whose length covers the highest segment end address (`8192` for UV-5R) uses absolute radio addresses as offsets. Encode **patches in place**; it must not wipe unread bytes with `0xFF`, and it must not grow or shrink the image. A packed driver read stays packed; a sparse image stays sparse. Padding a packed clone out to the sparse size misaligns segments that skip a hole (Kenwood TM-D710A block `0x7F`).

## Paged flash

Some radios store one segment as fixed-size pages tagged by a byte at the end of each page. A map may declare:

```json
"pageTable": { "segment": "mainConfig", "pageSize": 4096, "tagOffset": 4095 }
```

Only maps with `pageTable` may use struct `firstGroup`, struct `countFrom`, `emptyWhen.offset`, `emptyWhen.equals` as a byte list, or field kind `bcd-tone`. The schema and codec reject those keys otherwise.

On decode, the codec copies each page into a temporary logical buffer at `tag × pageSize`. Missing tags read as `0xFF`. Duplicate tags inside a struct’s span throw. All `seek` and `countFrom` values in the map are logical addresses in that buffer. **Encode** with `pageTable` returns the raw image unchanged for now (decode-only phase). Maps without `pageTable` are unchanged.

A map that sets `pageTable` must set `minApiVersion` to **18.14.0** or the api version that first contains these fields. See [ADR 0003](/developer/adr/0003-memory-map-dsl.md#amendment-paged-maps-and-channel-occupancy-2026-12-29). Requires ham-radio-api **18.14.0** and ham-radio-utils **4.30.0** or the versions that first contain them.

## Root shape

```json
{
  "version": "1.0.0",
  "description": "Baofeng UV-5R channels + settings",
  "groups": [
    {
      "id": "basic",
      "label": "Basic",
      "icon": "i-lucide-sliders-horizontal",
      "groups": [
        { "id": "receive", "label": "Receive" },
        { "id": "display", "label": "Display" }
      ]
    }
  ],
  "channelBindings": {
    "records": "channels",
    "names": "names",
    "nameField": "name",
    "receiveFrequency": "rxfreq",
    "transmitFrequency": "txfreq",
    "receiveTone": "rxtone",
    "transmitTone": "txtone"
  },
  "structs": []
}
```

Optional on a struct: `count` + `stride` for repeated records; `groupSize` + `groupPad` when records are packed into clone blocks with padding (Kenwood TH-D74: 6 × 40-byte memories + 16 pad = 256); `firstGroup` when the first run of records uses a different group size and pad (requires `groupSize`; **paged maps only**); `countFrom` for a header `u16` that bounds used slots (**paged maps only**); `emptyWhen` / `clearEmpty` for channel occupancy. Kenwood TM-D710A memories are a flat 16-byte stride at `0x1700` (no group padding).

## Struct display metadata

A struct may declare optional `ui: { label?, group? }`. This is display-only: it does not affect EEPROM layout or the codec.

- `label` is shown in the Driver tab Settings rail. When it is absent or blank, the rail shows the struct `id`.
- `group` overrides prefix grouping. It is a Settings rail group id (`radio`, `dtmf`, `repeater`, `pm`, `aprs`, `sky`, `other`). When absent, the UI groups by struct id prefix.

A map that declares struct `ui` must set `minApiVersion` to 18.13.0 or the API version that first contains it. Maps without struct `ui` are unchanged. See [ADR 0003](/developer/adr/0003-memory-map-dsl#amendment-struct-display-metadata-2026-12-25).

## Fields

Sequential layout from `seek`. Bitfields pack **MSB-first** within a byte (Chirp bitwise style).

| `type` | Meaning |
| --- | --- |
| `u8` | One byte (or multi-byte via `value.length` for ascii/digits/dtmf/bbcd/lbcd) |
| `u16` | Little-endian 16-bit (Chirp `ul16`); also used with `tone` |
| `u32` | Little-endian 32-bit (Chirp `ul32`; Kenwood TH-D74 frequencies in Hz) |
| `bits` | Bitfield; requires `width` (1–8) |

Set `"reserved": true` for padding. Reserved fields advance the cursor but are omitted from decode output.

### Value kinds

| `value.kind` | Result |
| --- | --- |
| `integer` | Number (`min` / `max` for UI) |
| `boolean` | `0` / nonzero → boolean |
| `enum` | Index into `values[]` |
| `ascii` | `length` bytes, stop at `0x00`/`0xFF` |
| `digits` | Decimal digit bytes → number × `scale` (VFO freq uses `scale: 10`) |
| `dtmf` | Index into `charset` (default `0123456789 *#ABCD`), `0xFF` terminates |
| `bbcd` | Packed BCD → integer (band limits) |
| `lbcd` | Chirp little-endian “hex digits are decimal” → Hz (`scale`, default 10) |
| `tone` | UV-5R tone word: none / CTCSS (`>= ctcssMin`) / DCS index into `values` (+ `reverseOffset` for R) |
| `ctcss-index` | CTCSS stored as an index into `values` (Hz × 10). Kenwood TH-D74 `rtone` / `ctone`. |
| `dcs-index` | DCS stored as an index into `values`. Kenwood TH-D74 `dtcs_code`. |
| `bcd-tone` | Two-byte BCD tone on `u16` (**paged maps only**). See table below. |

**`bcd-tone` (paged maps only).** Low byte first on the wire.

| Bytes (low, high) | Result |
| --- | --- |
| `FF FF` or `00 00` | none |
| high `< 0x80` | CTCSS in tenths of a Hz (`85 08` → 88.5 Hz) |
| high `0x80–0xBF` | DCS normal (`25 81` → D125N) |
| high `0xC0–0xFE` | DCS inverted (`11 C4` → D411R) |

Invalid BCD digits decode as none. Decode only until write support lands.

### Occupancy

For repeated structs (channels):

```json
{
  "emptyWhen": { "equals": 255 },
  "clearEmpty": true
}
```

- Decode: if the byte at `emptyWhen.offset` (default `0`, the first byte) equals `equals`, or matches any value when `equals` is an array, the slot is `null`.
- On **paged maps**, `countFrom` supplies a logical address of a little-endian `u16`; instances at or above that count decode as empty (values above struct `count` are clamped). Extended `emptyWhen` (`offset`, list `equals`) is allowed only with `pageTable`.
- Encode: missing/`null` instances are filled with `0xFF` for `stride` bytes when `clearEmpty` is true (Chirp-like clear). Paged maps do not encode channel patches in this phase.

### UI metadata

Non-reserved fields should include `ui` for schema-driven forms and tables.

- **Radio-wide settings:** `collectMemoryMapUiFields` (skips channel-bound structs).
- **Settings groups:** declare a top-level `groups` array. Each group has `id` and `label`, and may include `description`, `icon` (Iconify name), and `warning` (`title` + `description`). A radio-wide field’s `ui.group` must match a group `id`. Declaration order is the left-nav order on the Settings tab.
- **Settings sub-groups:** a group may include nested `groups`. Those become headed sections in the settings panel. Set field `ui.subgroup` to the nested group `id`. Fields without `subgroup` stay at the top of the panel. `collectMemoryMapUiGroups` applies this metadata and omits empty groups and empty sub-groups. Fields whose `ui.group` is not declared still appear after the declared groups.
- **Descriptions:** field, group, and sub-group `description` values appear in a help-icon tooltip after the label. Integer `min` / `max`, short enum lists, and ASCII length are shown in that tooltip when a description is present.
- **Front-panel menu:** optional `ui.menu` is `{ "number": 0, "code": "SQL" }`. The tooltip shows it as `Menu 0 · SQL`. Omit `menu` when the setting is not a numbered keypad item.
- **Display order:** struct field order is the EEPROM layout. Set `ui.order` (lower first) to change Settings-tab order without moving bytes. Fields without `order` keep declaration order.
- **Per-channel extras:** put `ui` on fields of the `channelBindings.records` struct and set `ui.group` to `channel`. That id is not a settings group and is not declared in `groups`. `collectChannelMemoryMapUiFields` returns those fields for Channels-table columns. Bound RadioChannel fields (`rxfreq`, tones, …) are omitted. Use `formatMemoryMapFieldValue` for read-only cell text.

Widgets: `integer`, `select`, `switch`, `text`, `number`. Set `writable: false` for firmware / read-only messages.

```json
{
  "id": "squelch",
  "type": "u8",
  "value": { "kind": "integer", "min": 0, "max": 9 },
  "ui": {
    "group": "basic",
    "subgroup": "receive",
    "label": "Carrier Squelch Level",
    "widget": "integer",
    "description": "How strong a received signal must be before the speaker unmutes.",
    "menu": { "number": 0, "code": "SQL" }
  }
}
```

## Channel bindings and reusable RadioChannel

`channelBindings` maps decoded record fields onto the portable [`RadioChannel`](https://github.com/springfield-ham-radio/ham-radio-api) core:

| Portable (`RadioChannel`) | Map field roles |
| --- | --- |
| `name` | `names` struct + `nameField` |
| `receiveFrequency` / `transmitFrequency` | Hz from `lbcd` |
| `receiveTone` / `transmitTone` | From `tone` |

Everything else on the channel record (power, wide/NFM, scan skip, PTT-ID, BCL, …) lands in `RadioProgrammedChannel.settings`.

Duplex, offset, and Chirp `tmode` are **derived** from RX/TX + tones in the UI if needed—they are not EEPROM fields. Store absolute frequencies and concrete tones so a future channel library can reuse `RadioChannel` across radios.

Helpers:

- `decodeRadioProgram` / `encodeRadioProgram` — full program round-trip
- `bindingsToChannels` / `programToChannelSettings` — bag ↔ channels

## Adding a radio without codec code

1. Write Protocol DSL `readMemory` / `writeMemory` and `memoryConfig.segments`. UV-5R write uses 16-byte blocks, a 50ms pause, and two skipped calibration holes — see the [Protocol DSL](./dsl).
2. Author `memory-maps/<model>-settings.json` with radio addresses, channel structs, bindings, and UI groups.
3. Reference it from the radio config (`memoryMap.$ref`) and call `decodeRadioProgram` / `encodeRadioProgram` from a thin codec.
4. Validate with `SchemaValidator.validateMemoryMap` (`radio-memory-map-schema.json` in `@springfield/ham-radio-utils`).

## UV-5R reference map

Shipped as [`uv5r-settings.json`](https://github.com/springfield-ham-radio/radio-module-baofeng/blob/main/src/shared/memory-maps/uv5r-settings.json) in `@springfield/radio-module-baofeng`.

Includes:

- `channels` / `names` (128 × 16) with full Chirp channel bitfields
- Radio-wide groups: basic, advanced, workmode, other, dtmf, service (declared in `groups`, with panel sub-groups and a calibration warning on service)

## API

- Types: `@springfield/ham-radio-api` — `RadioMemoryMap`, `RadioMemoryMapGroup`, `RadioMemoryMapSubgroup`, `channelBindings`, nested `RadioSettings`
- Engine: `decodeMemoryMap`, `encodeMemoryMap`, `decodeRadioProgram`, `encodeRadioProgram`, `radioAddressToBufferOffset`
- UI helpers: `collectMemoryMapUiFields`, `collectMemoryMapUiGroups`, `groupMemoryMapUiFields` (skips channel-bound structs)
