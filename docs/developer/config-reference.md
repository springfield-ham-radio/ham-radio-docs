# Radio config reference

A radio module config is one `configs/<model>.json` file. [Build a radio driver](/developer/build-a-radio-driver) walks through the Baofeng UV-5R file. This page lists the fields.

Two checks apply, and they are not the same list:

- `SchemaValidator.validateRadioProtocol` in `@springfield/ham-radio-utils` compiles `src/schemas/radio-protocol-schema.json`. The root object does **not** set `additionalProperties: false`, so fields that the schema does not name are still accepted. After the schema check, the validator requires `serialConfig.baudRate` to be a member of `serialConfig.baudRates` when that array is present.
- `validateConfiguration` in `@springfield/ham-radio-registry` requires `id.model`, `serialConfig`, `memoryConfig`, a non-empty `readMemory`, a non-empty `writeMemory`, and `settingsSchema`. It also checks `readMessage`, `writeMessage`, and `catMessage` when they are present. It does not reject unknown fields, and it does not require `minApiVersion`.

`yarn pack:release` in the manufacturer repo requires `minApiVersion`, `id.model`, `id.name`, and `version`, and it requires the file name to be `configs/<id.model>.json`.

Step behavior is [Protocol DSL](/developer/protocols/dsl). Memory-map behavior is [Memory-map DSL](/developer/protocols/memory-map). The tables below are the field lists from the schemas those pages describe.

## Protocol schema fields

<!-- generated:protocol -->

Generated from `src/schemas/radio-protocol-schema.json` in [`springfield-ham-radio/ham-radio-utils`](https://github.com/springfield-ham-radio/ham-radio-utils) at `4ea00b8da0d6b3bdcd53ad7986c84a7cafc5bf82`.

Radio Protocol DSL Schema. Schema for defining radio communication protocols as send/expect exchanges

Required: `id`, `version`, `description`, `serialConfig`, `memoryConfig`, `settingsSchema`, `readMemory`, `writeMemory`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | object | Radio identification information |
| `version` | yes | string, pattern `^\d+\.\d+\.\d+$` | Version of the radio configuration |
| `description` | yes | string | Human-readable description of the radio configuration |
| `settingsSchema` | yes | object | Schema definitions for radio settings and channels |
| `serialConfig` | yes | object | Serial port configuration |
| `memoryConfig` | yes | object | Memory configuration for radio segments |
| `readMemory` | yes | array of protocolStep | Protocol steps for reading memory |
| `writeMemory` | yes | array of protocolStep | Protocol steps for writing memory |
| `onError` |  | onError | Optional cleanup exchanges run after a read or write failure (or cancel) |
| `framing` |  | framing |  |
| `session` |  | session |  |
| `firmware` |  | firmwareRule |  |

### id

Radio identification information

Required: `model`, `name`, `manufacturer`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `model` | yes | string | Radio model identifier |
| `name` | yes | string | Human-readable radio name |
| `manufacturer` | yes | string | Radio manufacturer name |
| `family` |  | string | Optional catalog grouping for firmware-specific configs of one hardware family |

### settingsSchema

Schema definitions for radio settings and channels

Required: `model`, `settingsSchema`, `channelSchema`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `model` | yes | string | Radio model identifier |
| `settingsSchema` | yes | object | JSON schema for radio settings |
| `channelSchema` | yes | object | JSON schema for radio channels |

### serialConfig

Serial port configuration

Required: `baudRate`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `baudRate` | yes | integer, 1200–115200 | Default serial baud rate used to open the programming port. Must be included in baudRates when that list is present. |
| `baudRates` |  | array of integer, 1200–115200, min items 1, unique | Baud rates the radio programming port accepts. Omit when only baudRate is valid. The HamBench import and write dialogs show a selector when more than one value is listed. |
| `dataBits` |  | enum `5`, `6`, `7`, `8`, default `8` | Number of data bits |
| `stopBits` |  | one of the shapes below | Number of stop bits |
| `parity` |  | enum `none`, `even`, `odd`, default `none` |  |
| `rtscts` |  | boolean | Hardware RTS/CTS flow control (Kenwood TH-D74 clone on macOS) |
| `rts` |  | boolean | RTS line after open. TH-F6 live CAT needs false |
| `dtr` |  | boolean | DTR line after open |

#### stopBits

Number of stop bits

Exactly one of these shapes:


##### integer

enum `1`, `2`.


##### number

enum `1.5`.


### memoryConfig

Memory configuration for radio segments

Required: `chunkSize`, `addressSize`, `addressEndianness`, `segments`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `chunkSize` | yes | integer, min 1 | Size of memory chunks in bytes |
| `addressSize` | yes | integer, 1–4 | Size of addresses in bytes for memory operations |
| `addressEndianness` | yes | enum `big`, `little` | Byte order for address values in memory operations |
| `segments` | yes | map of object | Memory segment definitions |
| `protect` |  | array of protectedRange | EEPROM ranges that must never be written |

#### segments

Memory segment definitions

map of object.


##### segments entry

Required: `startAddress`, `endAddress`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `startAddress` | yes | integer, min 0 | Starting address of the memory segment |
| `endAddress` | yes | integer, min 0 | Inclusive ending address of the memory segment |

### Definitions

#### onError

Per-operation cleanup steps. Items are send/expect exchanges only; no chunked read/write or CAT loops.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `readMemory` |  | array of protocolExchangeStep | Cleanup exchanges after a failed or cancelled readMemory |
| `writeMemory` |  | array of protocolExchangeStep | Cleanup exchanges after a failed or cancelled writeMemory |

#### protocolStep

A single protocol step: an exchange, a chunked read, a chunked write, or a live CAT memory loop

Exactly one of: `readStep`, `writeStep`, `catReadStep`, `catWriteStep`, `exchangeStep`.


#### byteToken

Literal byte or placeholder token

Exactly one of these shapes:


##### integer

integer, 0–255.


##### string

string, min length 1.


##### string

const `$data`.


##### string

string, pattern `^\$(address|block|chunkSize|length)(:(u8|u16le|u16be|u24le|u24be|u32le|u32be))?([+-][0-9]+)?$`.


##### string

const `$session`.


##### string

string, pattern `^\$var\.[A-Za-z0-9_]+(:(u8|u16le|u16be|u24le|u24be|u32le|u32be))?$`.


#### sendData

Bytes and placeholders to send

array of byteToken.


#### expect

Expected serial reply: exact byte(s), opaque length, or a framed pattern

Exactly one of these shapes:


##### byteToken

See `byteToken`.


##### array

array of byteToken, min items 1.


##### bytes

Required: `bytes`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `bytes` | yes | integer, min 1 | Accept any content of this many bytes |

##### until

Required: `until`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `until` | yes | byteToken | Read until this delimiter byte; the delimiter is not included (Kenwood CAT CR) |

##### prefix

Required: `prefix`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `prefix` | yes | array of byteToken, min items 1 |  |

#### catMemory

Live CAT memory loop over logical channel records

Required: `segment`, `count`, `recordSize`, `pack`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `segment` | yes | string | Memory segment that receives packed records |
| `count` | yes | integer, min 1 | Number of channel indexes to scan |
| `recordSize` | yes | integer, min 1 | Packed logical record size in bytes |
| `pack` | yes | enum `kenwood-th-f6` | CAT reply packer |
| `indexWidth` |  | integer, 1–6, default `3` | Zero-padded decimal width of the memory index (TH-F6 uses 3) |
| `emptyByte` |  | integer, 0–255, default `255` | Fill byte for empty memories |
| `timeout` |  | integer, min 1 | Timeout in milliseconds for each CAT line |
| `interCommandDelayMs` |  | integer, min 0 | Milliseconds to wait between CAT commands |

#### catReadStep

Read memories with live CAT commands

Required: `catRead`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `description` |  | string |  |
| `catRead` | yes | catMemory |  |

#### catWriteStep

Write memories with live CAT commands

Required: `catWrite`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `description` |  | string |  |
| `catWrite` | yes | catMemory |  |

#### exchangeStep

Top-level exchange with optional extract, retry and failWhen

At least one of `send`, or `expect`, or `setBaudRate`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `description` |  | string | Human-readable description of the step |
| `send` |  | sendData |  |
| `expect` |  | expect |  |
| `timeout` |  | integer, min 1, default `5000` | Timeout in milliseconds |
| `delay` |  | integer, min 0 | Milliseconds to wait after send |
| `setBaudRate` |  | integer, 1200–115200 | Switch serial baud rate before send/expect (TH-D74 clone transfers at 57600) |
| `framed` |  | boolean | When false, send and receive raw bytes |
| `extract` |  | map of extract |  |
| `retry` |  | retry |  |
| `failWhen` |  | array of failWhen, min items 1 |  |

#### readStep

Chunked memory read

Required: `read`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `description` |  | string | Human-readable description of the step |
| `read` | yes | object, no extra fields |  |

##### read

Required: `segments`, `send`, `expect`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `segments` | yes | array of string, min items 1 | Memory segment names to read |
| `send` | yes | sendData |  |
| `expect` | yes | expect |  |
| `ack` |  | protocolExchangeStep | Optional exchange after each chunk (inherits read.retry) |
| `timeout` |  | integer, min 1 | Timeout in milliseconds for each chunk exchange |
| `delay` |  | integer, min 0 | Milliseconds to wait after each accepted chunk, including after ack |
| `ready` |  | byteToken | Byte prefixed to the next chunk when ack.expect times out. UV-5R clone uses 0x06 with ack.timeout 50 so a silent radio is not held until it answers 0xFE. |
| `framed` |  | boolean |  |
| `retry` |  | retry |  |

#### writeStep

Chunked memory write

Required: `write`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `description` |  | string | Human-readable description of the step |
| `write` | yes | object, no extra fields |  |

##### write

Required: `segments`, `send`, `expect`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `segments` | yes | array of string, min items 1 | Memory segment names to write |
| `send` | yes | sendData |  |
| `expect` | yes | expect |  |
| `chunkSize` |  | integer, min 1 | Override memoryConfig.chunkSize for this write (UV-5R clone writes 16-byte blocks) |
| `delay` |  | integer, min 0 | Milliseconds to wait after each accepted block (UV-5R clone waits 50ms) |
| `skip` |  | array of object, no extra fields | Inclusive radio-address ranges that must not be uploaded |
| `timeout` |  | integer, min 1 | Timeout in milliseconds for each chunk exchange |
| `framed` |  | boolean |  |
| `retry` |  | retry |  |
| `verify` |  | writeVerify |  |
| `alignment` |  | integer, min 1 | Chunk start and length must be multiples of this value |

###### skip

Required: `startAddress`, `endAddress`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `startAddress` | yes | integer, min 0 | Inclusive start address of a skipped range |
| `endAddress` | yes | integer, min 0 | Inclusive end address of a skipped range |

#### integerType

enum `u8`, `u16le`, `u16be`, `u24le`, `u24be`, `u32le`, `u32be`.


#### crcParameters

Required: `width`, `poly`, `init`, `refIn`, `refOut`, `xorOut`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `width` | yes | enum `8`, `16`, `24`, `32` |  |
| `poly` | yes | string |  |
| `init` | yes | string |  |
| `refIn` | yes | boolean |  |
| `refOut` | yes | boolean |  |
| `xorOut` | yes | string |  |
| `check` |  | string |  |

#### checksumAlgorithm

Exactly one of these shapes:


##### string

enum `crc16-xmodem`, `crc16-ibm-3740`, `crc16-kermit`, `crc16-modbus`, `crc16-arc`, `crc8-smbus`, `sum8`, `xor8`.


##### crc

Required: `crc`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `crc` | yes | crcParameters |  |

##### sum8

Required: `sum8`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `sum8` | yes | object, no extra fields |  |

###### sum8

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `complement` |  | enum `ones`, `twos` |  |

#### frameField

Exactly one of these shapes:


##### id + type + bytes

Required: `id`, `type`, `bytes`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string |  |
| `type` | yes | const `const` |  |
| `bytes` | yes | array of byteToken, min items 1 |  |

##### id + type + size + counts

Required: `id`, `type`, `size`, `counts`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string |  |
| `type` | yes | const `length` |  |
| `size` | yes | integer, 1–4 |  |
| `endianness` |  | enum `little`, `big` |  |
| `counts` | yes | array of string, min items 1 |  |
| `adjust` |  | integer |  |

##### id + type

Required: `id`, `type`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string |  |
| `type` | yes | const `payload` |  |

##### id + type + algorithm + covers

Required: `id`, `type`, `algorithm`, `covers`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string |  |
| `type` | yes | const `checksum` |  |
| `algorithm` | yes | checksumAlgorithm |  |
| `endianness` |  | enum `little`, `big` |  |
| `covers` | yes | array of string, min items 1 |  |

#### frameTransform

Required: `type`, `covers`, `key`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `type` | yes | const `xor` |  |
| `covers` | yes | array of string, min items 1 |  |
| `key` | yes | array of byteToken, min items 1 |  |
| `keyStart` |  | enum `span`, `frame` |  |

#### frameDecode

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `verifyChecksum` |  | boolean |  |
| `resync` |  | enum `header`, `none` |  |
| `maxFrameBytes` |  | integer, min 1 |  |
| `discardEcho` |  | boolean |  |

#### framing

Required: `layout`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `layout` | yes | array of frameField, min items 1 |  |
| `transforms` |  | array of frameTransform |  |
| `decode` |  | frameDecode |  |

#### session

Required: `token`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `token` | yes | object, no extra fields |  |
| `idleTimeoutMs` |  | integer, min 1 |  |

##### token

Required: `length`, `value`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `length` | yes | integer, 1–32 |  |
| `value` | yes | one of the shapes below |  |

###### value

Exactly one of these shapes:


###### shape 1

const `random`.


###### array

array of byteToken, min items 1.


#### extract

Required: `offset`, `type`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `offset` | yes | integer, min 0 |  |
| `length` |  | integer, min 1 |  |
| `type` | yes | one of the shapes below |  |
| `trim` |  | const `nul` |  |

##### type

Exactly one of these shapes:


###### string

enum `ascii`, `bytes`, `hex`.


###### integerType

See `integerType`.


#### retry

Required: `attempts`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `attempts` | yes | integer, min 1 |  |
| `delayMs` |  | integer, min 0 |  |
| `on` |  | array of enum `timeout`, `mismatch`, min items 1, unique |  |

#### failWhen

Required: `prefix`, `message`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `prefix` | yes | array of byteToken, min items 1 |  |
| `message` | yes | string, min length 1 |  |

#### writeVerify

Required: `send`, `expect`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `send` | yes | sendData |  |
| `expect` | yes | expect |  |
| `timeout` |  | integer, min 1 |  |

#### protectedRange

Required: `startAddress`, `endAddress`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `startAddress` | yes | integer, min 0 |  |
| `endAddress` | yes | integer, min 0 |  |
| `reason` |  | string |  |

#### firmwareRule

Required: `variable`, `label`, `match`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `variable` | yes | string, min length 1 |  |
| `label` | yes | string, min length 1 |  |
| `match` | yes | one of the shapes below |  |
| `onMismatch` |  | object, no extra fields |  |
| `message` |  | string |  |

##### match

Exactly one of these shapes:


###### exact

Required: `exact`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `exact` | yes | array of string, min items 1 |  |

###### prefix

Required: `prefix`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `prefix` | yes | one of the shapes below |  |

###### prefix

Exactly one of these shapes:


###### string

string.


###### array

array of string, min items 1.


###### regex

Required: `regex`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `regex` | yes | string, min length 1 |  |
| `semver` |  | string |  |

##### onMismatch

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `write` |  | const `refuse` |  |
| `read` |  | enum `refuse`, `warn`, `allow` |  |

#### protocolExchangeStep

Serial exchange without session extract, retry or failWhen (ack sub-exchanges and onError cleanup)

At least one of `send`, or `expect`, or `setBaudRate`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `description` |  | string | Human-readable description of the step |
| `send` |  | sendData |  |
| `expect` |  | expect |  |
| `timeout` |  | integer, min 1, default `5000` | Timeout in milliseconds |
| `delay` |  | integer, min 0 | Milliseconds to wait after send |
| `setBaudRate` |  | integer, 1200–115200 | Switch serial baud rate before send/expect (TH-D74 clone transfers at 57600) |
| `framed` |  | boolean | When false, send and receive raw bytes |

<!-- /generated:protocol -->

## Fields the protocol schema does not name

Shipping configs in [radio-module-baofeng](https://github.com/springfield-ham-radio/radio-module-baofeng/blob/main/configs/baofeng-uv5r.json) and [radio-module-kenwood](https://github.com/springfield-ham-radio/radio-module-kenwood/blob/main/configs/kenwood-th-d74.json) set the fields in this section. The protocol schema allows them because its root does not forbid extra properties. There is no second JSON schema in ham-radio-utils for this section. The shapes below are the fields those configs and the registry types use.

### `$schema`

Shipping configs set `$schema` to `https://springfield-ham-radio.com/schemas/radio-config-v1.json`. Tests call `SchemaValidator.validateRadioProtocol` on the utils schema vendored above. That `$schema` string is not the `$id` of `radio-protocol-schema.json`.

### `minApiVersion`

Required by `pack:release` and by the [catalog schema](https://github.com/springfield-ham-radio/radio-module-catalog/blob/main/catalog.schema.json). Strict `major.minor.patch`. The pack script rejects a missing value and does not default it.

[ADR 0009](/developer/adr/0009-per-radio-modules) set the floor for configs that existed at the cutover to `18.0.1` and removed the old pack default of `17.3.0`. A later config can set a higher floor. Kenwood TH-D74 and TM-D710A set `18.3.0` because their `onError` cleanup needs that API ([ADR 0011](/developer/adr/0011-protocol-onerror)). Baofeng UV-5R and Kenwood TH-F6 stay on `18.0.1`.

### API version compatibility

HamBench compares the module floor with the API package it was built with.

- `APP_HAM_RADIO_API_VERSION` in [`radio-module-install.ts`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/app/utils/radio-module-install.ts) is `hamRadioApiPackage.version`, the installed `@springfield/ham-radio-api` version. On current `main` of ham-radio-ui that dependency is `18.3.0`.
- Official install reads `minApiVersion` from the catalog entry. Local zip install reads it from the packed `configs/*.json`. A missing value, or a value that is not `major.minor.patch`, fails the install.
- `isApiVersionCompatible(installedApiVersion, minApiVersion)` in `@springfield/ham-radio-registry` is `compareSemver(installed, min) >= 0`. The app installs the module when its own API version is greater than or equal to the module floor. Otherwise it refuses the install and reports both versions.

[ADR 0005](/developer/adr/0005-module-distribution-github-catalog) describes an older literal `'17.3.0'` constant. That is not the check current HamBench runs. Do not write `17.3.0` into a new config to match that record.

Raising `minApiVersion` blocks older HamBench builds for that radio only. The catalog document's `schemaVersion` is a separate switch: current HamBench reads schema version 3 only.

### `capabilities`

`RadioCapabilities` in ham-radio-registry:

| Field | UV-5R | When to set it |
| --- | --- | --- |
| `memoryRead` | `true` | The protocol can download memory |
| `memoryWrite` | `true` | The protocol can upload memory |
| `channelProgramming` | `true` | Channel memories are editable |
| `settingsProgramming` | `true` | Radio-wide settings are editable |
| `liveControl` | omitted | Set `true` only together with a `cat` block. Live VFO is independent of clone `read` / `write` |

### `bands`

Optional array of ADIF band tokens for bands this model can transmit on. HamBench shows them on the saved radio and compares them with a logged contact. Omit the field when coverage is unknown. Do not list receive-only ranges.

Tokens used by the shipping modules and the user guide: `160m`, `80m`, `40m`, `30m`, `20m`, `17m`, `15m`, `12m`, `10m`, `6m`, `2m`, `1.25m`, `70cm`, `33cm`, `23cm`.

UV-5R sets `"bands": ["2m", "70cm"]`. The protocol schema does not enumerate these tokens.

### `codec`

| Field | Value for a new module |
| --- | --- |
| `type` | `"memoryMap"` |

`createMemoryMapCodec()` in `@springfield/ham-radio-utils` encodes and decodes. The registry type still allows `"shared"` and `"inline"` for old experiments. [ADR 0004](/developer/adr/0004-radio-modules-json-only) says new modules must not use those.

### `memoryMap`

| Field | UV-5R |
| --- | --- |
| `$ref` | `"../src/shared/memory-maps/uv5r-settings.json"` |

The path is relative to the config file. `pack:release` copies that file, and every relative `$ref` it reaches, into the radio zip. The map file itself is checked with `SchemaValidator.validateMemoryMap`.

### `metadata`

Shipping Baofeng and Kenwood configs set `author`, `license`, `homepage`, and `repository`. The registry TypeScript type `RadioConfigMetadata` also declares `moduleId`, `moduleVersion`, `pluginPath`, and `lastUpdated`. The shipping JSON does not set those four.

### `cat`

Present when `capabilities.liveControl` is `true`. HamBench uses it for the live VFO page. It is independent of `catRead` / `catWrite` memory steps ([Protocol DSL](/developer/protocols/dsl)). `RadioCatConfig` in ham-radio-registry:

| Field | Role |
| --- | --- |
| `protocol` | Command family, for example `"kenwood"` |
| `wakeCr` | Send a wake CR and discard buffered replies before `ID` |
| `vfoCount` | How many VFOs to poll. Default 1 |
| `frequencyCommands` | Frequency commands to try in order, for example `["FQ", "FO"]` |
| `frequencyWidth` | Digit width of the frequency field |
| `vfoChannel` | Frequency command is a multi-field VFO channel. Omit a separate `modeCommand` when this is true |
| `bandIndexed` | `FQ`, `MD`, and `PC` take a band index first (Kenwood TH-D74). Do not set when `vfoChannel` is true |
| `bandModes` | Mode names available per band index. The CAT code is still the index into `modes` |
| `vfoModeCommand` | Command that reads VFO or memory activity, for example `"VM"` |
| `vfoModes` | Names indexed by that command's value, for example `["VFO", "Memory", "Call", "DV"]` |
| `modes` | Mode names in CAT code order |
| `powers` | Power names in CAT code order, as shown on the radio |
| `modeCommand` | Separate mode command, for example `"MD"` |
| `powerBandIndex` | Pass the band index to `PC` |
| `bandControl` | Read `BC` for CTRL/PTT band |

The four fields after `vfoChannel` are optional and ship with `@springfield/ham-radio-registry` 2.2.0 ([registry ADR 0001](https://github.com/springfield-ham-radio/ham-radio-registry/blob/v2.2.0/docs/adr/0001-band-indexed-cat-fields.md), [PR #48](https://github.com/springfield-ham-radio/ham-radio-registry/pull/48)). TM-D710A (`vfoChannel`) and TH-F6 omit them and stay valid. `bandModes` names must appear in `modes`. HamBench rejects `bandIndexed` together with `vfoChannel`. Session behavior is [ham-radio-ui ADR 0022](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/docs/adr/0022-kenwood-band-indexed-cat.md). Copy a `cat` block from the Kenwood module config for the model you match.

#### TH-D74 `cat` example

From [`configs/kenwood-th-d74.json`](https://github.com/springfield-ham-radio/radio-module-kenwood/blob/main/configs/kenwood-th-d74.json) at driver version `1.28.0`. `modes` index is the `MD` code. `bandModes[0]` and `bandModes[1]` are band indices 0 and 1.

```json
{
  "protocol": "kenwood",
  "vfoCount": 2,
  "frequencyCommands": ["FQ"],
  "frequencyWidth": 10,
  "modes": ["FM", "DV", "AM", "LSB", "USB", "CW", "NFM", "DR", "WFM", "R-CW"],
  "bandModes": [
    ["FM", "DV", "AM", "NFM", "DR", "WFM"],
    ["FM", "DV", "AM", "LSB", "USB", "CW", "NFM", "DR", "WFM", "R-CW"]
  ],
  "powers": ["H", "M", "L", "EL"],
  "modeCommand": "MD",
  "bandControl": true,
  "bandIndexed": true,
  "powerBandIndex": true,
  "vfoModeCommand": "VM",
  "vfoModes": ["VFO", "Memory", "Call", "DV"]
}
```

A new command family needs a driver change in `@springfield/ham-radio-driver`, not a new key invented in the module.

### `readMessage`, `writeMessage`, and `catMessage`

Optional setup text HamBench shows before Read, Write, or CAT, such as the cable or port to use. Each one is a `RadioDialogMessage`. `catMessage` is optional; when it is omitted, the CAT dialog shows `readMessage`. `validateRadioDialogMessage` in `@springfield/ham-radio-api`:

| Field | Rule |
| --- | --- |
| `title` | Plain text, required when the object is present, trimmed, 1–80 characters |
| `body` | Optional plain text, trimmed, 1–600 characters when present. Newlines are kept. Omit it for a single-line hint that shows only the title |
| `severity` | `"info"` or `"warning"`. Omit it for info |

TH-D74 sets `readMessage` and `writeMessage`. UV-5R omits them. Control characters other than tab and newline are rejected.

## Sample config

This is the UV-5R header from `configs/baofeng-uv5r.json` at driver version `3.7.0`. The arrays in the repo are the real clone steps; they are not copied here. Read them from the [file](https://github.com/springfield-ham-radio/radio-module-baofeng/blob/main/configs/baofeng-uv5r.json) and from [Protocol DSL](/developer/protocols/dsl).

```json
{
  "$schema": "https://springfield-ham-radio.com/schemas/radio-config-v1.json",
  "id": {
    "model": "baofeng-uv5r",
    "name": "Baofeng UV-5R",
    "manufacturer": "Baofeng"
  },
  "version": "3.7.0",
  "minApiVersion": "18.0.1",
  "description": "UV-5R and UV-5RE Plus models",
  "capabilities": {
    "memoryRead": true,
    "memoryWrite": true,
    "channelProgramming": true,
    "settingsProgramming": true
  },
  "bands": ["2m", "70cm"],
  "metadata": {
    "author": "Springfield Ham Radio",
    "license": "MIT",
    "homepage": "https://springfield-ham-radio.com",
    "repository": "https://github.com/springfield-ham-radio/radio-module-baofeng"
  },
  "settingsSchema": {
    "model": "baofeng-uv5r",
    "settingsSchema": { "$ref": "../src/shared/schemas/settings-schema.json" },
    "channelSchema": { "$ref": "../src/shared/schemas/channel-schema.json" }
  },
  "memoryMap": { "$ref": "../src/shared/memory-maps/uv5r-settings.json" },
  "codec": { "type": "memoryMap" },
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
  }
}
```

A new radio starts `version` at `1.0.0`. Bump that field when the config or a file it `$ref`s changes ([ADR 0006](/developer/adr/0006-per-driver-config-semver)). The catalog `version` is this value ([ADR 0009](/developer/adr/0009-per-radio-modules)).

## Memory-map schema fields

<!-- generated:memory-map -->

Generated from `src/schemas/radio-memory-map-schema.json` in [`springfield-ham-radio/ham-radio-utils`](https://github.com/springfield-ham-radio/ham-radio-utils) at `4ea00b8da0d6b3bdcd53ad7986c84a7cafc5bf82`.

Radio Memory-Map DSL Schema. Schema for defining radio EEPROM settings layout as JSON (Chirp MEM_FORMAT as data)

Required: `structs`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `version` |  | string | Optional map version |
| `description` |  | string |  |
| `structs` | yes | array of struct, min items 1 |  |
| `channelBindings` |  | channelBindings |  |
| `groups` |  | array of group |  |
| `profiles` |  | array of profile |  |
| `pageTable` |  | pageTable |  |
| `zoneBindings` |  | zoneBindings |  |

Without `pageTable`, `structs` must also be array of unpagedStruct.

Without `pageTable`, `zoneBindings` is not allowed.

### Definitions

#### stringChoice

Required: `label`, `value`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `label` | yes | string, min length 1 |  |
| `value` | yes | string |  |

#### stringChoices

array of stringChoice, min items 1.


#### seek

Exactly one of these shapes:


##### integer

integer, min 0.


##### string

string, pattern `^(0[xX][0-9a-fA-F]+|[0-9]+)$`.


#### channelBindings

Required: `records`, `receiveFrequency`, `transmitFrequency`, `receiveTone`, `transmitTone`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `records` | yes | string, min length 1 |  |
| `names` |  | string, min length 1 |  |
| `nameField` |  | string, min length 1 |  |
| `receiveFrequency` | yes | string, min length 1 |  |
| `transmitFrequency` | yes | string, min length 1 |  |
| `receiveTone` | yes | string, min length 1 |  |
| `transmitTone` | yes | string, min length 1 |  |
| `extras` |  | string, min length 1 |  |
| `specials` |  | channelBindingsSpecials |  |
| `splitTones` |  | channelBindingsSplitTones |  |
| `displayNumberOffset` |  | integer, min 0 |  |

#### channelBindingsSplitToneSide

Required: `mode`, `code`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `mode` | yes | string, min length 1 |  |
| `code` | yes | string, min length 1 |  |

#### channelBindingsSplitTones

Required: `receive`, `transmit`, `ctcss`, `dcs`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `receive` | yes | channelBindingsSplitToneSide |  |
| `transmit` | yes | channelBindingsSplitToneSide |  |
| `ctcss` | yes | array of integer, min items 1 |  |
| `dcs` | yes | array of integer, min items 1 |  |
| `noneMode` |  | integer, min 0 |  |
| `ctcssMode` |  | integer, min 0 |  |
| `dcsMode` |  | integer, min 0 |  |
| `reverseDcsMode` |  | integer, min 0 |  |

#### channelBindingsSpecials

Required: `start`, `labels`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `start` | yes | integer, min 0 |  |
| `labels` | yes | array of string, min length 1 |  |

#### emptyWhen

Required: `equals`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `offset` |  | integer, min 0 |  |
| `equals` | yes | one of the shapes below |  |

##### equals

Exactly one of these shapes:


###### integer

integer, 0–255.


###### array

array of integer, 0–255, min items 1.


#### pageTable

Required: `segment`, `pageSize`, `tagOffset`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `segment` | yes | string, min length 1 |  |
| `pageSize` | yes | integer, min 1 |  |
| `tagOffset` | yes | integer, min 0 |  |

#### firstGroup

Required: `size`, `pad`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `size` | yes | integer, min 1 |  |
| `pad` | yes | integer, min 0 |  |

#### countFrom

Exactly one of these shapes:


##### seek

See `seek`.


##### object

Required: `seek`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `seek` | yes | seek |  |
| `type` |  | enum `u8`, `u16` |  |

#### zoneBindings

Required: `records`, `membersField`, `memberCountField`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `records` | yes | string, min length 1 |  |
| `nameField` |  | string, min length 1 |  |
| `membersField` | yes | string, min length 1 |  |
| `memberCountField` | yes | string, min length 1 |  |
| `memberIndexBase` |  | enum `0`, `1` |  |

#### unpagedStruct

Paged-only struct keys and kinds, rejected when the map has no pageTable

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `firstGroup` |  | not allowed |  |
| `countFrom` |  | not allowed |  |
| `emptyWhen` |  | object |  |
| `fields` |  | array of object |  |

##### emptyWhen

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `offset` |  | not allowed |  |
| `equals` |  | integer |  |

##### fields

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `count` |  | not allowed |  |
| `value` |  | object |  |

###### value

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` |  | any except `bcd-tone` |  |

#### group

Required: `id`, `label`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string, min length 1 |  |
| `label` | yes | string, min length 1 |  |
| `description` |  | string |  |
| `icon` |  | string, min length 1 |  |
| `warning` |  | object, no extra fields |  |
| `groups` |  | array of subgroup |  |

##### warning

Required: `title`, `description`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `title` | yes | string, min length 1 |  |
| `description` | yes | string, min length 1 |  |

#### subgroup

Required: `id`, `label`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string, min length 1 |  |
| `label` | yes | string, min length 1 |  |
| `description` |  | string |  |

#### ui

Required: `group`, `label`, `widget`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `group` | yes | string |  |
| `subgroup` |  | string, min length 1 |  |
| `section` |  | string, min length 1 |  |
| `sectionOrder` |  | integer, min 0 |  |
| `label` | yes | string |  |
| `widget` | yes | enum `integer`, `select`, `switch`, `text`, `number` |  |
| `description` |  | string |  |
| `menu` |  | object, no extra fields |  |
| `writable` |  | boolean |  |
| `order` |  | integer |  |
| `scale` |  | number | Display divisor: stored integer divided by scale for UI (e.g. Hz → MHz with 1000000) |
| `unit` |  | string, min length 1 | Suffix label shown with the scaled display value (e.g. MHz) |
| `step` |  | number | Increment in display units for steppers or spinners |
| `storageOffset` |  | number | Added to the stored integer before dividing by scale for display; subtracted after round(display × scale) on encode. EEPROM bytes are unchanged (e.g. -1000000 shows 1 MHz below the stored Hz word). |
| `profileId` |  | string, min length 1 |  |

##### menu

Required: `number`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `number` | yes | integer, min 0 |  |
| `code` |  | string, min length 1 |  |

#### profileNameSource

Required: `struct`, `field`, `startIndex`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `struct` | yes | string, min length 1 |  |
| `field` | yes | string, min length 1 |  |
| `startIndex` | yes | integer, min 0 |  |

#### profile

Required: `id`, `label`, `structs`, `slots`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string, min length 1 |  |
| `label` | yes | string, min length 1 |  |
| `structs` | yes | array of string, min length 1, min items 1 |  |
| `slots` | yes | array of string, min length 1, min items 1 |  |
| `activeField` |  | string, min length 1 |  |
| `nameSource` |  | profileNameSource |  |

#### value

Exactly one of these shapes:


##### integer

Required: `kind`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `integer` |  |
| `min` |  | number |  |
| `max` |  | number |  |
| `scale` |  | number | Multiplier after reading raw integer (decoded = raw × scale; encode writes round(value / scale)) |

##### boolean

Required: `kind`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `boolean` |  |

##### enum

Required: `kind`, `values`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `enum` |  |
| `values` | yes | array of string, min items 1 |  |

##### ascii

Required: `kind`, `length`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `ascii` |  |
| `length` | yes | integer, min 1 |  |
| `pad` |  | integer, 0–255 |  |
| `choices` |  | stringChoices |  |

##### digits

Required: `kind`, `length`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `digits` |  |
| `length` | yes | integer, min 1 |  |
| `scale` |  | number |  |

##### dtmf

Required: `kind`, `length`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `dtmf` |  |
| `length` | yes | integer, min 1 |  |
| `charset` |  | string |  |
| `choices` |  | stringChoices |  |

##### bbcd

Required: `kind`, `length`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `bbcd` |  |
| `length` | yes | integer, min 1 |  |

##### lbcd

Required: `kind`, `length`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `lbcd` |  |
| `length` | yes | integer, min 1 |  |
| `scale` |  | number |  |

##### tone

Required: `kind`, `values`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `tone` |  |
| `values` | yes | array of integer, min items 1 |  |
| `ctcssMin` |  | integer |  |
| `reverseOffset` |  | integer |  |

##### ctcss-index

Required: `kind`, `values`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `ctcss-index` |  |
| `values` | yes | array of integer, min items 1 |  |

##### dcs-index

Required: `kind`, `values`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `dcs-index` |  |
| `values` | yes | array of integer, min items 1 |  |

##### bcd-tone

Required: `kind`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `bcd-tone` |  |

#### field

Required: `id`, `type`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string, min length 1 |  |
| `type` | yes | enum `u8`, `u16`, `u32`, `bits`, `char` |  |
| `count` |  | integer, min 1 |  |
| `width` |  | integer, 1–8 |  |
| `reserved` |  | boolean |  |
| `value` |  | value |  |
| `ui` |  | ui |  |

##### When `count` is set

Required: `value`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `type` |  | enum `u8`, `u16`, `u32` |  |
| `value` | yes | object |  |

###### value

Required: `kind`.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `kind` | yes | const `integer` |  |

#### struct

Required: `id`, `seek`, `fields`.

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `id` | yes | string, min length 1 |  |
| `seek` | yes | seek |  |
| `fields` | yes | array of field, min items 1 |  |
| `count` |  | integer, min 1 |  |
| `stride` |  | integer, min 1 |  |
| `groupSize` |  | integer, min 1 |  |
| `groupPad` |  | integer, min 0 |  |
| `countFrom` |  | countFrom |  |
| `firstGroup` |  | firstGroup |  |
| `emptyWhen` |  | emptyWhen |  |
| `clearEmpty` |  | boolean |  |
| `ui` |  | structUi |  |

#### structUi

Extra fields are rejected.

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `label` |  | string, min length 1 |  |
| `group` |  | string, min length 1 |  |

<!-- /generated:memory-map -->
