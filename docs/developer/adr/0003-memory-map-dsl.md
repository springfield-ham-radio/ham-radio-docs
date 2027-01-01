# ADR 0003: Memory-Map DSL

- **Status:** Accepted
- **Date:** 2026-10-10

**Later decision.** Optional `profiles?: RadioMemoryMapProfile[]` on `RadioMemoryMap` scopes repeating structs to a named slot selector. See [Amendment: optional profiles](#amendment-optional-profiles-2026-12-20). Maps that omit `profiles` keep the original Settings UI.

**Later decision.** Optional `ui?: { label?: string; group?: string }` on a memory-map struct is display metadata for the Driver tab Settings rail. See [Amendment: struct display metadata](#amendment-struct-display-metadata-2026-12-25). Maps that omit struct `ui` keep showing struct ids.

**Later decision.** Optional `pageTable` on `RadioMemoryMap` decodes tagged flash pages through a logical buffer, and `firstGroup`, `countFrom`, `emptyWhen.offset`, list `equals` and `bcd-tone` are allowed only with it. All are decode-only for now. See [Amendment: paged maps and channel occupancy](#amendment-paged-maps-and-channel-occupancy-2026-12-29). Maps without `pageTable` are unchanged.

**Later decision.** Typed `countFrom`, scalar array `field.count`, and `zoneBindings` (which projects zone records onto `RadioProgram.zones`) are decode-only and allowed only with `pageTable`. Optional `channelBindings.displayNumberOffset` is display-only and allowed on any map. See [Amendment: zones, scalar arrays and display numbering](#amendment-zones-scalar-arrays-and-display-numbering-2026-12-29).

## Context

After the Protocol DSL reads or writes named memory segments, HamBench must interpret the byte image as channels and radio-wide settings. Radio modules ship a JSON memory map next to the protocol config. A generic codec in [ham-radio-utils](https://github.com/springfield-ham-radio/ham-radio-utils) ([`memory-map-codec.ts`](https://github.com/springfield-ham-radio/ham-radio-utils/blob/main/src/memory/memory-map-codec.ts), [`radio-memory-map-schema.json`](https://github.com/springfield-ham-radio/ham-radio-utils/blob/main/src/schemas/radio-memory-map-schema.json)) decodes and encodes that layout so new radios do not need a hand-written TypeScript decoder.

CHIRP and other tools use different on-disk image layouts for some models. HamBench maps use **radio EEPROM addresses**. UV-5R documents the Chirp offset relationship in the shipped map and in [Memory-Map DSL](/developer/protocols/memory-map).

## Decision

**Memory-Map DSL.** Layout is JSON: `structs`, optional `groups` for Settings UI, optional `profiles` for indexed slot groups, `channelBindings` to portable [`RadioChannel`](https://github.com/springfield-ham-radio/ham-radio-api), field `ui` metadata (`group`, `subgroup`, `menu`, `order`, widgets), and optional struct `ui` display metadata (`label`, `group`).

**Addresses and buffers.** Addresses in the map are radio-native, not Chirp image offsets. The driver may pack segments into a contiguous buffer or keep a sparse image; encode **patches in place** without wiping unread bytes or changing image size. See [Memory-Map DSL](/developer/protocols/memory-map) for packed vs sparse rules.

**Binary layout.** Multi-byte integers (`u16`, `u32`) are little-endian in the codec. Bitfields pack MSB-first within a byte. Repeated channel structs may use `count`, `stride`, `groupSize`, `groupPad`, `emptyWhen`, and `clearEmpty`.

**Value kinds.** The schema defines kinds including `integer`, `boolean`, `enum`, `ascii`, `digits`, `dtmf`, `bbcd`, `lbcd`, `tone`, `ctcss-index`, and `dcs-index` on field types `u8` / `u16` / `u32` / `bits` / `char`. The living schema is authoritative; the developer guide lists them for readers.

**Portable channel vs EEPROM.** `channelBindings` project decode output onto `RadioChannel` (frequencies in Hz, tones). Duplex, repeater offset, and tone *mode* on that portable model are derived in the UI when needed—they are not required EEPROM fields. Individual radios may still store offset or shift in VFO or settings structs (for example UV-5R VFO fields in [`uv5r-settings.json`](https://github.com/springfield-ham-radio/radio-module-baofeng/blob/main/src/shared/memory-maps/uv5r-settings.json)).

**Adding a radio.** Author protocol segments, a memory map, and `codec.type: "memoryMap"` in the config. Validate with `SchemaValidator.validateMemoryMap`. No per-radio codec TypeScript in the module ([ADR 0004](./0004-radio-modules-json-only.md)).

## Options considered

**TypeScript decoder per radio.** Rejected for official modules. It duplicates the generic codec and blocks JSON-only distribution.

**Use Chirp image offsets as map addresses.** Rejected. Maps target radio EEPROM; conversion notes (for example UV-5R +8 ident prefix) belong in map metadata and docs, not as the primary addressing scheme.

**JSON map + `createMemoryMapCodec()`.** Accepted.

## Consequences

- Memory-map changes are reviewed against the schema and round-trip tests in module repos.
- UI Settings and Channels columns are driven from map `ui` and `channelBindings` without per-radio forms in ham-radio-ui.
- CHIRP source remains reference-only for layout understanding ([ADR 0007](./0007-mit-license-no-chirp-code.md)).
- Incorrect Chirp-to-radio conversion in prose tables is fixed in the protocol docs when found; this ADR does not duplicate every address example.

## Amendment: optional profiles (2026-12-20)

**Optional `profiles`.** A memory map may declare `profiles?: RadioMemoryMapProfile[]` on `RadioMemoryMap`:

```ts
interface RadioMemoryMapProfile {
  id: string;            // e.g. "pm"
  label: string;         // e.g. "Programmable Memory"
  structs: string[];     // struct IDs scoped to this profile
  slots: string[];       // display labels per 0-based index, e.g. ["PM0 (OFF)", "PM1", ...]
  activeField?: string;  // e.g. "block1.pmrecall" (0-based index of radio's active slot)
  nameSource?: {
    struct: string;      // e.g. "pmNames"
    field: string;       // e.g. "pmname"
    startIndex: number;  // e.g. 1 (pmNames[0] labels slot 1 = PM1)
  };
}
```

**UI field metadata.** `collectMemoryMapUiFields` may tag collected fields with optional `profileId?: string`:

- Fields whose struct is listed in a profile's `structs` array are tagged with that profile's `id`.
- Existing dot paths stay unchanged (for example `pm0.0.pf1key` … `pm0.5.pf1key`).
- The automatic ` ${index + 1}` label suffix is omitted for profiled fields. The UI renders a profile selector bar from `slots` (for example `PM0 (OFF)`–`PM5`), filters profiled fields to the selected `arrayIndex`, and keeps non-profile global fields visible.
- When `activeField` is set, it supplies the default selected slot on load and marks that slot as active.
- When `nameSource` is set, the UI appends the user's custom slot name (for example `PM1 · APRS`). `startIndex` is the slot index that `nameSource` entry `0` labels.
- Radios without `profiles` are unaffected.

## Amendment: struct display metadata (2026-12-25)

**Optional `ui` on a struct.** A memory-map struct may declare `ui?: { label?: string; group?: string }`:

- `label` is the human-readable struct name shown in the Driver tab Settings rail. When absent or blank, the UI shows the struct `id`.
- `group` is the Settings rail group id (`radio`, `dtmf`, `repeater`, `pm`, `aprs`, `sky`, `other`). When absent, the UI groups by struct id prefix. An unknown id shows under Other.

Struct `ui` is display metadata only. It does not change EEPROM layout, decode or encode. The key sits under `ui`, like field display metadata, and matches the Driver rail redesign Bryan approved on Dec 23, 2026.

Ships in ham-radio-api 18.13.0 and ham-radio-utils 4.29.0. Because `definitions.struct` sets `additionalProperties: false`, a map that declares struct `ui` must set `minApiVersion` to 18.13.0 or the api version that first contains it ([ADR 0013](./0013-memory-map-special-channels.md) pattern). Maps without struct `ui` are unchanged.

## Amendment: paged maps and channel occupancy (2026-12-29)

Bryan approved this amendment on 2026-12-29.

**Optional `pageTable` on `RadioMemoryMap`.** Some radios store a segment as fixed-size flash pages, each carrying a tag byte that says which logical page it holds:

```json
"pageTable": { "segment": "main", "pageSize": 4096, "tagOffset": 4095 }
```

- Once per call, `decodeMemoryMap()` builds a temporary logical buffer from the named segment. The page whose tag byte (at `tagOffset` within the page) is `t` is copied to logical address `t × pageSize`. The raw image is not changed.
- A tag that is not present reads as `0xFF` fill.
- If a tag that falls inside the range a struct uses appears on more than one page, decode throws a clear error rather than guess. Tags no struct uses may repeat (free `0xFF` and obsolete `0x00` pages do).

**Logical addresses.** In a map that sets `pageTable`, every `seek` and `countFrom` is a logical address in that buffer, not a radio address. This is an exception to **Addresses and buffers** above. Maps without `pageTable` keep radio-native addresses.

**Decode only.** When `pageTable` is set, `encodeMemoryMap()` returns the image unchanged. This is a temporary exception to **encode patches in place**, so a raw backup stays a faithful copy of flash. Encoding into pages comes with write support.

**Fields allowed only with `pageTable`.** The following are valid only in a map that sets `pageTable`. `radio-memory-map-schema.json` rejects them otherwise, and `decodeMemoryMap()` and `encodeMemoryMap()` throw.

- **`firstGroup` on a struct** lets the first group differ from later ones and reuses `groupSize` and `groupPad`. It requires `groupSize`. In this made-up layout every group fills one 4096-byte page:

  ```json
  "seek": "0x8020", "count": 500, "stride": 40,
  "firstGroup": { "size": 100, "pad": 64 },
  "groupSize": 102, "groupPad": 16
  ```

  Records 0–99 start at `0x8020`. Record 100 starts at `0x9000` (`0x8020 + 100*40 + 64`), and each later group of 102 starts one page on.
- **`countFrom` on a struct** is the address (`number | string`, like `seek`) of a little-endian `u16` holding how many slots are in use. Slots at or past that number decode as empty. A value above `count` is clamped to `count`.
- **`emptyWhen.offset`** (default `0`) picks the byte tested, and **`emptyWhen.equals`** may be one byte or a list.
- **`bcd-tone`** is a value kind on a `u16` field: two bytes, low byte first, decoded to `RadioMemoryMapToneValue`. Decode only for now.

  | Bytes | Result |
  | --- | --- |
  | `FF FF` or `00 00` | none |
  | high byte `< 0x80` | CTCSS in tenths of a Hz, 4 BCD digits (`85 08` = 885) |
  | high byte `0x80–0xBF` | DCS normal (`25 81` = D125N) |
  | high byte `0xC0–0xFE` | DCS inverted, polarity `R` ([ADR 0017](./0017-dcs-polarity-on-radio-tone.md)) (`11 C4` = D411R) |

  Invalid BCD digits decode as none.

Ships in ham-radio-api 18.14.0 and ham-radio-utils 4.30.0. A radio config whose memory map uses `pageTable` must set `minApiVersion` to 18.14.0 or the api version that first contains it ([ADR 0013](./0013-memory-map-special-channels.md) pattern). Maps without `pageTable` are unchanged.

## Amendment: zones, scalar arrays and display numbering (2026-12-29)

Bryan approved this amendment on 2026-12-29.

The additions below, except `displayNumberOffset`, are valid only in a map that sets `pageTable` and are decode-only.

**Typed `countFrom`.** Struct `countFrom` may also be `{ seek, type?: "u8" | "u16" }`. Bare `number | string` stays a little-endian `u16`. In this made-up example, `"countFrom": { "seek": "0x7000", "type": "u8" }` reads only the byte at `0x7000`, so a nonzero byte at `0x7001` does not change the count.

**Scalar array `field.count`.** A `u8`, `u16` or `u32` field whose `value.kind` is `integer` may set `count` (integer ≥ 1). It spans element width × `count` bytes and decodes to `number[]`. This made-up field spans 32 bytes:

```json
{ "id": "slots", "type": "u16", "count": 16, "value": { "kind": "integer" } }
```

**`zoneBindings` → `RadioProgram.zones`.** A map may declare `zoneBindings`:

```ts
interface RadioZone {
  zoneNumber: number; // 0-based zone index, like channelNumber
  name: string;
  channels: number[]; // ordered 0-based channelNumber values
}

interface RadioMemoryMapZoneBindings {
  records: string;
  nameField?: string; // default "name"
  membersField: string;
  memberCountField: string;
  memberIndexBase?: 0 | 1; // stored channel-number base (default 0)
}
```

- The struct named by `records` always decodes as an array.
- For each record, `decodeRadioProgram()` reads `membersField`, takes the first `memberCountField` entries (clamped to the array length), subtracts `memberIndexBase`, drops indices `< 0` or `>= regularCapacity`, and keeps only the first position of a repeated member.
- `zones` is omitted when the map has no `zoneBindings`. The bound struct is left out of `RadioProgram.settings`, like `channelBindings.records`.

Made-up example: with `memberIndexBase: 1`, a member count of `3` and members `[5, 2, 0, 9, …]`, the zone's `channels` is `[4, 1]`. The `0` becomes `-1` and drops, and `9` is past the count.

**`displayNumberOffset`.** `channelBindings` may set `displayNumberOffset` (integer ≥ 0, default `0`) in any map, paged or not. User-visible slot numbers become `index + displayNumberOffset` through `memoryMapChannelDisplayLabel()`, and [ADR 0013](./0013-memory-map-special-channels.md) special labels take precedence. The codec, `channelNumber`, selection keys and `RadioZone.channels` stay 0-based. `memberIndexBase` describes how zone members are stored; `displayNumberOffset` only changes what the user sees.

Ships in ham-radio-api 18.15.0 and ham-radio-utils 4.31.0. As policy, with no new memory-map lint, a radio config whose memory map uses any addition above must set `minApiVersion` to 18.15.0 or the api version that first contains it ([ADR 0013](./0013-memory-map-special-channels.md) pattern). Because `channelBindings` sets `additionalProperties: false`, this includes maps without `pageTable` that set `displayNumberOffset`. Maps without these keys are unchanged.

## Amendment: menu layout for settings groups (2027-01-01)

**Optional `layout` and `menuItems` on a settings group.** A `RadioMemoryMap.groups[]` entry may declare `layout?: "menu"` and, only with it, `menuItems?: { number: number; label: string; placeholder?: "notDecoded" | "noSetting" }[]`.

- A group with `layout: "menu"` is shown as the radio's menu: one column, one row per menu item, in `ui.menu.number` order, each item once with its number. Fields that share a `ui.menu.number` form one item. Subgroup headings are not drawn in such a group.
- When an item has several fields, a `menuItems` entry with the same number supplies the item label. A field whose label equals that item label stays on the item row; the other fields are indented under it, unnumbered. Without an entry, every field of the item is indented.
- A `menuItems` entry with `placeholder` marks a menu item that has no field. `notDecoded` shows "Not decoded yet". `noSetting` shows only the label, for status screens and actions. Placeholders are display metadata, not fields, and never appear in decoded settings.
- Fields without `ui.menu` in a menu group follow the numbered items, unnumbered.
- Menu groups always show item numbers. The Show menu numbers preference still controls other groups.
- Groups without `layout` keep the existing grid, column preference and menu-number behavior.

`layout` and `menuItems` are display metadata. They do not change EEPROM layout, decode or encode. Ships in ham-radio-api 18.16.0 and ham-radio-utils 4.32.0. Older apps don't validate memory maps at run time, so `minApiVersion` is what keeps them from loading a driver that uses these keys. Because the group definition sets `additionalProperties: false`, a map that declares either key must set `minApiVersion` to 18.16.0 or the api version that first contains it ([ADR 0013](./0013-memory-map-special-channels.md) pattern). Maps without these keys are unchanged.
