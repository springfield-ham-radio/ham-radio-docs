# ADR 0017: DCS polarity on RadioTone

- **Status:** Accepted
- **Date:** 2026-12-19

## Context

HamBench's memory-map layer (`RadioMemoryMapToneValue` in `ham-radio-api`) already models DCS polarity as `"N" | "R"`, and the codec in `ham-radio-utils` encodes and decodes inverted DCS for radios whose memory maps support it (such as Baofeng UV-5R `reverseOffset` and Quansheng UV-K5 `splitTones`). However, the portable `RadioTone` interface has only `{ tone, type }`, so `ham-radio-utils` drops polarity on decode (`toneToRadioTone`) and hardcodes `"N"` on encode (`radioToneToMapTone`). CHIRP CSV import and export likewise drop or hardcode `DtcsPolarity` to `"NN"`.

Bryan approved this record on 2026-12-19.

## Decision

1. Add `export type DcsPolarity = "N" | "R"` and an optional `polarity?: DcsPolarity` field to `RadioTone` in `ham-radio-api`.
2. `"N"` (or omitted) means normal polarity; `"R"` means inverted (reverse) polarity. Omitting `polarity` for normal DCS and for CTCSS/none keeps existing callers, snapshots, and equality checks backward compatible.
3. Use `"N" | "R"` (not `"N" | "I"`) as the single wire/model representation to match `RadioMemoryMapToneValue`, CHIRP `DtcsPolarity`, and `codec-display.ts`. User-facing copy says `"inverted DCS 023"` or `"DCS 023R"` (and `"Normal"` / `"Inverted"` in controls).
4. `ham-radio-utils` preserves `polarity` in `toneToRadioTone` and `radioToneToMapTone`. Radios whose memory maps lack a polarity field (e.g. Kenwood `dcs-index`) continue to encode `"R"` as normal on the wire, and `ham-radio-ui` surfaces a non-blocking validation warning when an inverted DCS channel targets such a radio.

## Options considered

- **Library-only columns in `ham-radio-ui`:** Round-trips CHIRP import/export without touching `ham-radio-api` or `ham-radio-utils`, but drops polarity on radio read/write even for radios whose codec already supports it. Rejected because the codec work is already done.
- **Separate `RadioToneType.DCS_INVERTED` enum value:** Breaks every `switch`/`=== RadioToneType.DCS` check across repos. Rejected in favor of an optional field.
- **`"N" | "I"` instead of `"N" | "R"`:** Would require translating to/from `"N" | "R"` at both the memory-map and CHIRP boundaries. Rejected.

## Consequences

- Minor (`feat:`) releases of `ham-radio-api` (`18.10.0`) and `ham-radio-utils` (`4.27.0`); no changes needed in `ham-radio-driver` or `radio-module-*`.
- SQLite migration 18 in `ham-radio-ui` adds nullable `transmit_dcs_polarity` and `receive_dcs_polarity` columns to `saved_channels`.
- Channel packs (`schemaVersion: 1`, ui ADR 0010) remain unchanged for now because `channel-pack.schema.json` sets `"additionalProperties": false` on `$defs.tone`; adding polarity to channel packs would require a separate schema change.
