# ADR 0002: Protocol DSL

- **Status:** Accepted
- **Date:** 2026-10-10

**Later decision.** A top-level unframed exchange whose `expect` is literals, `$length`, then `$data` reads its length from the reply. See [Amendment: variable-length unframed exchange replies](#amendment-variable-length-unframed-exchange-replies-2026-12-29).

## Context

HamBench talks to radios over serial using a shared driver. Each radio describes its clone or CAT workflow as JSON steps beside `serialConfig` and `memoryConfig` in the module config. The desktop app and tests load that JSON; modules do not ship executable driver code.

The step vocabulary, schema, and interpreter already exist across [ham-radio-api](https://github.com/springfield-ham-radio/ham-radio-api) (`RadioProtocolStep` in [`src/radio/protocol.ts`](https://github.com/springfield-ham-radio/ham-radio-api/blob/main/src/radio/protocol.ts)), [ham-radio-utils](https://github.com/springfield-ham-radio/ham-radio-utils) ([`radio-protocol-schema.json`](https://github.com/springfield-ham-radio/ham-radio-utils/blob/main/src/schemas/radio-protocol-schema.json)), and [ham-radio-driver](https://github.com/springfield-ham-radio/ham-radio-driver) ([`protocol-interpreter.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/protocol-interpreter.ts) and [`src/executors/`](https://github.com/springfield-ham-radio/ham-radio-driver/tree/main/src/executors)). Shipped configs include Baofeng UV-5R, Kenwood TH-F6, TH-D74, and TM-D710A.

[ham-radio-ui#60](https://github.com/springfield-ham-radio/ham-radio-ui/issues/60) (Icom IC-2730A) needs behavior the current step union cannot express: an unsolicited frame stream after clone-out, per-frame checksums, and high-bit encoding. Mid-session baud changes are already covered by `setBaudRate` on exchange steps. That work is not implemented yet; this ADR records the DSL we use today and how to extend it.

Authoritative operator and field reference: [Protocol DSL](/developer/protocols/dsl) and [Protocols overview](/developer/protocols/).

## Decision

**Protocol DSL.** Radio I/O is a JSON array of typed steps (`readMemory` / `writeMemory`). There is no text grammar and no per-radio TypeScript driver. The interpreter dispatches each step to a built-in executor.

**Step types in use.** Top-level steps are: `exchange` (send / expect / `setBaudRate` / `delay` / `timeout`), chunked `read`, chunked `write`, `catRead`, and `catWrite`. Shape of `expect` is inferred (token, array, `{ bytes: N }`, `{ until: token }`). Byte tokens, placeholders (`$address`, `$block`, `$chunkSize`, `$length`, `$data`), inclusive `endAddress`, and `addressSize` / `addressEndianness` are defined in the types and schema; see the linked spec.

**Extending the DSL (convention from this date forward).** A new wire behavior that does not fit an existing step requires a new step type shipped together in:

1. `ham-radio-api` — extend `RadioProtocolStep` and related types.
2. `ham-radio-utils` — extend `radio-protocol-schema.json` and tests.
3. `ham-radio-driver` — add an executor and register it in [`StepExecutorRegistry`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/executors/registry.ts) (cat read/write before read/write before exchange).
4. Documentation in ham-radio-docs and tests in the driver and affected modules.

`ProtocolInterpreter.registerExecutor` and [`custom-step-example.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/examples/custom-step-example.ts) are for in-process experiments only. JSON modules cannot register custom executors.

**Packers (named code exception).** Live CAT memory loops may set `pack` on `catRead` / `catWrite`. Only [`kenwood-th-f6`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/cat-packers.ts) is implemented today. Packers turn CAT line replies into a fixed memory-map record; they are not a substitute for a new clone step type (for example Icom streamed frames).

**Error cleanup (not a step type).** Optional per-operation `onError` exchange lists run after failure or cancel; see [ADR 0011](./0011-protocol-onerror.md).

**Framing and firmware gate (config-level).** Framing and the firmware gate are config-level; see [ADR 0014](./0014-protocol-framing-firmware-gate.md).

## Options considered

**Text grammar or per-radio driver code.** Rejected. Every new radio would fork serial logic instead of editing JSON.

**Per-module TypeScript executors.** Rejected for distribution. Modules are JSON-only ([ADR 0004](./0004-radio-modules-json-only.md)).

**Model new protocols only as another packer.** Rejected when the wire shape is not “one CAT command → one line.” Streamed clone protocols need a dedicated step type.

**Shared JSON interpreter plus coordinated library releases for new step types.** Accepted.

## Consequences

- New radios extend existing step types where possible; otherwise the org ships a library release with the new step before a module can use it.
- Documentation and the protocol editor stay aligned with `radio-protocol-schema.json`, not with ad hoc executor names.
- Icom IC-2730A and similar radios are tracked as new step work ([issue #60](https://github.com/springfield-ham-radio/ham-radio-ui/issues/60)), not as module-only changes.
- Exchange step timeout defaults to 5000 ms, documented in [Protocol DSL](../protocols/dsl.md); implementation is in [`protocol-operations.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/protocol-operations.ts). CAT memory loops default to 2000 ms via `catTimeoutMs` in [`cat-packers.ts`](https://github.com/springfield-ham-radio/ham-radio-driver/blob/main/src/utils/cat-packers.ts), not on the Protocol DSL page.

## Amendment: variable-length unframed exchange replies (2026-12-29)

Bryan approved this amendment on 2026-12-29.

**Not a new step type.** [Protocol DSL](../protocols/dsl.md) already says `$length` in `expect` sizes `$data` from the reply. Unframed top-level exchanges did not do that: they waited for a fixed length. This amendment makes them follow the documented meaning.

**Scope.** It applies only to a top-level unframed exchange whose `expect` is literal tokens, one untyped `$length`, then `$data` as the last token. The driver reads through the length byte, checks the literals, then reads that many bytes under the same `timeout`. Extra received bytes are kept as residue. Chunked `read` and `write` steps keep today's behavior.

Made-up example. `extract` runs on the `$data` span, so `offset` is `0`, and omitting `length` takes the whole reply however long it is:

```json
{
  "description": "Read firmware string",
  "send": ["I", "0x02"],
  "expect": ["I", "0x02", "$length", "$data"],
  "extract": {
    "firmwareVersion": { "offset": 0, "type": "ascii" }
  }
}
```

Ships in ham-radio-driver 3.11.0, with ham-radio-api 18.14.0 and ham-radio-utils 4.30.0. A config that uses this shape must set `minApiVersion` to 18.14.0 or the api version that first contains it. `protocolLintErrors()` enforces that floor for top-level unframed exchanges.
