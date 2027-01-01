# Memory-Map DSL

The Memory-Map DSL is a JSON language for radio EEPROM *layout*: which bytes become which settings and channels. A generic codec in `@springfield/ham-radio-utils` decode/encodes it. Radio modules ship a map next to the [Protocol DSL](./dsl) so a new radio can expose settings and channels **without a TypeScript decoder**.

## Mental model

| Layer | Responsibility |
| --- | --- |
| Protocol DSL | Serial handshake + chunked read/write of named segments |
| Memory-Map DSL | Bytes in the image → nested bag (and back) |
| Channel bindings | Project channel structs into portable `RadioChannel` + slot `settings` |

Addresses in the map are **radio EEPROM addresses**, not Chirp image offsets. A map that sets `pageTable` uses logical addresses instead (see [Paged flash](#paged-flash)).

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

Some radios store a segment as fixed-size flash pages in any physical order. Each page carries a tag byte at `tagOffset` that names the logical page it holds. A map may declare:

```json
"pageTable": { "segment": "main", "pageSize": 4096, "tagOffset": 4095 }
```

On decode, the codec builds a temporary logical buffer once per call and copies the page tagged `t` to logical address `t × pageSize`. A missing tag reads as `0xFF` fill. A tag that falls inside the range a struct uses and appears on more than one page is a decode error; unused tags may repeat. Every `seek` and `countFrom` in the map is a logical address. Encode returns the image unchanged for now, so it stays exactly as read.

Only a map with `pageTable` may use struct `firstGroup`, struct `countFrom` (either form), field `count`, `zoneBindings`, `emptyWhen.offset`, a list `emptyWhen.equals`, or the `bcd-tone` kind. The schema rejects them otherwise, and decode and encode throw.

A radio config whose memory map uses `pageTable` must set `minApiVersion` to 18.14.0 or the API version that first contains it (ham-radio-utils 4.30.0). See [ADR 0003](/developer/adr/0003-memory-map-dsl#amendment-paged-maps-and-channel-occupancy-2026-12-29). Typed `countFrom`, field `count`, `zoneBindings` and `channelBindings.displayNumberOffset` raise that floor to 18.15.0 (ham-radio-utils 4.31.0). See [ADR 0003](/developer/adr/0003-memory-map-dsl#amendment-zones-scalar-arrays-and-display-numbering-2026-12-29).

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

Optional on a struct: `count` + `stride` for repeated records; `groupSize` + `groupPad` when records are packed into clone blocks with padding (Kenwood TH-D74: 6 × 40-byte memories + 16 pad = 256); `emptyWhen` / `clearEmpty` for channel occupancy. Kenwood TM-D710A memories are a flat 16-byte stride at `0x1700` (no group padding).

Paged maps may also set `firstGroup` (requires `groupSize`) when the first group differs, and `countFrom` (see [Occupancy](#occupancy)). In this made-up layout each group fills one 4096-byte page:

```json
"seek": "0x8020", "count": 500, "stride": 40,
"firstGroup": { "size": 100, "pad": 64 },
"groupSize": 102, "groupPad": 16
```

Records 0–99 start at `0x8020`. Record 100 starts at `0x9000` (`0x8020 + 100*40 + 64`), and each later group of 102 starts one page on.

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

In a paged map, a `u8` / `u16` / `u32` field whose `value.kind` is `integer` may set `count` (≥ 1) to decode a fixed-length `number[]` (decode only). The `slots` field in [Zones](#zones) spans 16 × 2 = 32 bytes.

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
| `bcd-tone` | Paged maps only. Two bytes on a `u16`, low byte first: BCD CTCSS or DCS (table below). Decode only for now. |

| `bcd-tone` bytes | Result |
| --- | --- |
| `FF FF` or `00 00` | none |
| high byte `< 0x80` | CTCSS in tenths of a Hz, 4 BCD digits (`85 08` = 885) |
| high byte `0x80–0xBF` | DCS normal (`25 81` = D125N) |
| high byte `0xC0–0xFE` | DCS inverted, polarity `R` (`11 C4` = D411R) |

Invalid BCD digits decode as none.

### Occupancy

For repeated structs (channels):

```json
{
  "emptyWhen": { "equals": 255 },
  "clearEmpty": true
}
```

- Decode: if the first byte of the instance equals `equals`, the slot is `null`.
- Encode: missing/`null` instances are filled with `0xFF` for `stride` bytes when `clearEmpty` is true (Chirp-like clear).

Paged maps may also set `emptyWhen.offset` (default `0`) to test another byte, give `equals` as a list, and set `countFrom` on the struct. A bare address (`number | string`, like `seek`) points at a little-endian `u16`, and `{ seek, type?: "u8" | "u16" }` sets the width. Slots at or past that count decode as empty, and a value above `count` is clamped to `count`.

### UI metadata

Non-reserved fields should include `ui` for schema-driven forms and tables.

- **Radio-wide settings:** `collectMemoryMapUiFields` (skips channel-bound structs).
- **Settings groups:** declare a top-level `groups` array. Each group has `id` and `label`, and may include `description`, `icon` (Iconify name), and `warning` (`title` + `description`). A radio-wide field’s `ui.group` must match a group `id`. Declaration order is the left-nav order on the Settings tab.
- **Settings sub-groups:** a group may include nested `groups`. Those become headed sections in the settings panel. Set field `ui.subgroup` to the nested group `id`. Fields without `subgroup` stay at the top of the panel. `collectMemoryMapUiGroups` applies this metadata and omits empty groups and empty sub-groups. Fields whose `ui.group` is not declared still appear after the declared groups.
- **Descriptions:** field, group, and sub-group `description` values appear in a help-icon tooltip after the label. Integer `min` / `max`, short enum lists, and ASCII length are shown in that tooltip when a description is present.
- **Front-panel menu:** optional `ui.menu` is `{ "number": 0, "code": "SQL" }`. The tooltip shows it as `Menu 0 · SQL`. Omit `menu` when the setting is not a numbered keypad item.
- **Menu layout:** a group may set `layout: "menu"` and, only with it, optional `menuItems` entries `{ number, label, placeholder? }`. The UI draws one column: rows follow `ui.menu.number` in number order, each number shown once, with fields that share a number forming one item. Fields in a menu group render as plain single controls, with no switch folding, memory-table, coordinate-pair or record-tab grouping. Several fields under one number are sub-settings, indented and unnumbered, in `ui.order`. `placeholder` values are `notDecoded` ("Not decoded yet" after the label) or `noSetting` (label only). Display metadata only; maps that declare either key must set `minApiVersion` to 18.16.0 ([ADR 0003](/developer/adr/0003-memory-map-dsl#amendment-menu-layout-for-settings-groups-2027-01-01)).

  ```json
  {
    "id": "display",
    "label": "Display Func",
    "layout": "menu",
    "menuItems": [
      { "number": 10, "label": "CH Mode Display" },
      { "number": 12, "label": "Language", "placeholder": "notDecoded" }
    ]
  }
  ```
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

`channelBindings.displayNumberOffset` (integer ≥ 0, default `0`) shifts the slot numbers users see, through `memoryMapChannelDisplayLabel()`. Internal `channelNumber` stays 0-based, and [special-channel](/developer/adr/0013-memory-map-special-channels) labels take precedence. It is allowed in any map, paged or not, and needs `minApiVersion` **18.15.0**.

Helpers:

- `decodeRadioProgram` / `encodeRadioProgram` — full program round-trip
- `bindingsToChannels` / `programToChannelSettings` — bag ↔ channels

## Zones

A paged map may set `zoneBindings` to project a repeating struct onto `RadioProgram.zones` (decode only). The bound struct always decodes as an array. Made-up fragment (`channelBindings` and other structs omitted):

```json
{
  "pageTable": { "segment": "main", "pageSize": 4096, "tagOffset": 4095 },
  "structs": [
    {
      "id": "banks",
      "seek": "0x6000",
      "count": 12,
      "stride": 40,
      "fields": [
        { "id": "name", "type": "u8", "value": { "kind": "ascii", "length": 7 } },
        { "id": "memberCount", "type": "u8", "value": { "kind": "integer" } },
        { "id": "slots", "type": "u16", "count": 16, "value": { "kind": "integer" } }
      ]
    }
  ],
  "zoneBindings": {
    "records": "banks",
    "membersField": "slots",
    "memberCountField": "memberCount",
    "memberIndexBase": 1
  }
}
```

Each record is 7 + 1 + 32 = 40 bytes. For each record, decode keeps the first `memberCount` slots, subtracts `memberIndexBase`, drops indices below `0` or at or past the regular channel capacity, and keeps only the first position of a repeated member. `banks` is left out of `RadioProgram.settings`. With `memberCount` `3` and `slots` `[5, 2, 0, 9, …]`, the zone's `channels` is `[4, 1]`.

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

- Types: `@springfield/ham-radio-api` — `RadioMemoryMap`, `RadioMemoryMapZoneBindings`, `RadioMemoryMapGroup`, `RadioMemoryMapSubgroup`, `RadioZone`, `channelBindings`, nested `RadioSettings`
- Engine: `decodeMemoryMap`, `encodeMemoryMap`, `decodeRadioProgram`, `encodeRadioProgram`, `radioAddressToBufferOffset`, `memoryMapChannelDisplayLabel`
- UI helpers: `collectMemoryMapUiFields`, `collectMemoryMapUiGroups`, `groupMemoryMapUiFields` (skips channel-bound structs)
