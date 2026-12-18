# Protocols & DSL Overview

The HamBench ecosystem uses JSON languages to describe clone-style serial I/O and EEPROM layout. A generic driver and codec interpret the data, so new radios are added with configuration rather than new TypeScript classes.

## Two DSLs

| DSL | Purpose |
| --- | --- |
| [Protocol DSL](./dsl) | Serial handshake and chunked memory transfer |
| [Memory-Map DSL](./memory-map) | EEPROM bytes ↔ radio settings (and UI metadata) |

## Why declarative radio support?

- **Radio independence**: One interpreter supports many radios.
- **Declarative**: Handshake, layout, and menus are data, not TypeScript.
- **Testable**: Protocol and memory-map JSON validate against schemas.

## Protocol DSL (I/O)

- **Exchange**: `send` bytes and `expect` a reply (exact ACK, N opaque bytes, or a framed pattern).
- **Chunk loop**: `read` / `write` repeats an exchange across named memory segments.
- **Placeholders**: `$address`, `$chunkSize`, `$length`, `$data` are filled in at runtime.
- **Write extras**: optional `chunkSize`, `delay`, and `skip` on a `write` step (UV-5R clone uses 16-byte blocks).
- **Read extras**: optional `delay` after each accepted chunk (Kenwood TM-D710A clone at 57600).
- **Framing and firmware gate** (api **18.8.0**, utils **4.26.0**, driver **3.10.1**): config-level `framing` wraps step payloads; `session` / `extract` / `$session` / `$var.*`; `firmware` gates memory I/O; write `protect`, `alignment`, and `verify`. Details in the [Protocol DSL](./dsl#framing).

## Memory-Map DSL (settings)

- **Structs** at radio EEPROM `seek` addresses with sequential fields.
- **Encodings**: integers, enums, booleans, ASCII, digit arrays, DTMF, BCD, bitfields.
- **UI metadata**: `groups` (left nav), nested sub-groups (panel sections), plus per-field group, label, widget.

See the [Memory-Map DSL](./memory-map) for UV-5R address conversion (Chirp image − 8) and the “no code” path for a new radio.

## Next steps

- Learn the [Protocol DSL](./dsl) in detail
- Learn the [Memory-Map DSL](./memory-map) in detail
- Follow [Build a radio driver](/developer/build-a-radio-driver) to put a protocol in a module
- Look up fields on the [Radio config reference](/developer/config-reference)
