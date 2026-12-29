# ADR 0003: Memory-Map DSL

- **Status:** Accepted
- **Date:** 2026-10-10

**Later decision.** Optional `profiles?: RadioMemoryMapProfile[]` on `RadioMemoryMap` scopes repeating structs to a named slot selector. See [Amendment: optional profiles](#amendment-optional-profiles-2026-12-20). Maps that omit `profiles` keep the original Settings UI.

**Later decision.** Optional `ui?: { label?: string; group?: string }` on a memory-map struct is display metadata for the Driver tab Settings rail. See [Amendment: struct display metadata](#amendment-struct-display-metadata-2026-12-25). Maps that omit struct `ui` keep showing struct ids.

**Later decision.** Optional `pageTable` remaps a tagged flash image to a logical buffer for decode; `firstGroup`, `countFrom`, extended `emptyWhen`, and `bcd-tone` apply only with `pageTable`. See [Amendment: paged maps and channel occupancy](#amendment-paged-maps-and-channel-occupancy-2026-12-29). Maps without `pageTable` are unchanged.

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

**Gating.** `pageTable`, struct `firstGroup`, struct `countFrom`, `emptyWhen.offset`, `emptyWhen.equals` as a byte list, and field kind `bcd-tone` are valid only on a map that sets `pageTable`. `radio-memory-map-schema.json` rejects them otherwise. `decodeMemoryMap()` and `encodeMemoryMap()` throw when they appear without `pageTable`. Struct `firstGroup` requires `groupSize` on the same struct.

**Logical addresses.** When `pageTable` is set, every struct `seek` and `countFrom` address is a **logical** address in the remapped buffer, not a radio EEPROM offset. This is an exception to the decision above that map addresses are radio-native. Without `pageTable`, addressing is unchanged.

**`pageTable` on `RadioMemoryMap`.**

```json
"pageTable": { "segment": "mainConfig", "pageSize": 4096, "tagOffset": 4095 }
```

- `decodeMemoryMap()` reads the named segment’s raw image, then once per call builds a temporary logical buffer: for each physical page in the segment, read the tag byte at `tagOffset` (0-based within the page) and copy that page’s bytes to logical address `tag × pageSize`.
- A tag that is not present in the image reads as `0xFF` fill for that logical page.
- If two pages in the segment share the same tag and both lie in the byte range a struct instance uses, decode throws a clear error instead of guessing. Tags no struct uses may repeat (for example free `0xFF` or obsolete `0x00` pages).
- **Decode-only for this phase.** When `pageTable` is set, `encodeMemoryMap()` returns the raw image unchanged. That is a temporary exception to **encode patches in place** until write support encodes into tagged pages. Maps without `pageTable` still patch in place.

**`firstGroup` on `RadioMemoryMapStruct`.** Reuses existing `groupSize` and `groupPad` when the first run of records differs from later groups (made-up layout):

```json
"seek": "0x20010",
"count": 200,
"stride": 32,
"firstGroup": { "size": 40, "pad": 64 },
"groupSize": 41,
"groupPad": 24
```

Records `0 … firstGroup.size − 1` start at `seek` with `stride` spacing. Record `firstGroup.size` starts after `firstGroup.size × stride + firstGroup.pad` bytes from `seek`. Each later group of `groupSize` records follows `groupSize × stride + groupPad` after the previous group.

**`countFrom`.** Optional string address (logical when `pageTable` is set) of a little-endian `u16` holding how many slots are in use. Instances at or above that index decode as empty. A header value above the struct `count` is clamped to `count`.

**`emptyWhen`.** Optional `offset` (default `0`) selects which byte within each instance is tested. `equals` is one integer byte `0–255` or an array of such bytes. If the byte at `offset` matches any listed value, the slot decodes as empty. The default `offset: 0` preserves prior maps that test the first byte only.

**`bcd-tone` on `u16` fields.** Two bytes, low byte first. Output is `RadioMemoryMapToneValue` ([ADR 0017](./0017-dcs-polarity-on-radio-tone.md) polarity `"R"` for inverted DCS). Decode only in this phase; encode with writes.

| Bytes (low, high) | Result |
| --- | --- |
| `FF FF` or `00 00` | none |
| high `< 0x80` | CTCSS in tenths of a Hz, four BCD digits (`85 08` → 88.5 Hz) |
| high `0x80–0xBF` | DCS normal (`25 81` → D125N) |
| high `0xC0–0xFE` | DCS inverted (`11 C4` → D411R) |

Invalid BCD digits decode as none.

**Driver semver.** A module that sets `pageTable` or uses any gated field above must set `minApiVersion` on the radio config to **18.14.0** or the api version that first contains these shapes ([ADR 0013](./0013-memory-map-special-channels.md) pattern: state the floor in the map and config; no separate memory-map lint rule for the floor).

Ships in ham-radio-api **18.14.0** and ham-radio-utils **4.30.0** or the versions that first contain them.
