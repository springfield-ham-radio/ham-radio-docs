# Driver editor

HamBench can draft a radio's protocol from the desktop app. The form builds serial settings, memory segments, protocol steps, the channel schema, and the memory map, including settings groups. Byte tokens are chosen as hex, one ASCII character, or a placeholder, so the saved JSON stays syntactically valid while the protocol is still incomplete.

The live CAT command profile is still a JSON file. See [Protocol DSL](/developer/protocols/dsl) and [Memory-map DSL](/developer/protocols/memory-map).

## Open it

Choose **View → Developer Mode**. The check is remembered. HamBench opens the **Driver** page and adds a Driver tab next to WaveBench. A warning at the top of the page explains that this edits the programming protocol. Close it to hide it until the next launch.

Turn Developer Mode off to hide that tab. The draft you started is restored when you turn Developer Mode back on or restart HamBench, until you open another driver or start blank.

## What the form writes

| Section | JSON |
| --- | --- |
| Setup | Identity (`id`, `version`, `description`, `capabilities`, optional channel-schema and memory-map paths), serial settings (`serialConfig`, including at least one supported baud rate, the default baud rate chosen from those speeds, and optional RTS/CTS or line levels), and `memoryConfig` segments. The protocol writes an open settings schema next to the channel schema path. Segment addresses are hex in the form, shown as `0x0000`; the JSON stores them as numbers. `endAddress` is inclusive |
| Channel | The channel JSON Schema: optional name, receive and transmit frequencies in hertz, and optional CTCSS or DCS tones. The JSON panel is that schema file. The protocol document keeps only its path |
| Memory | Channel bindings, the structs that hold the name, frequencies, and tones, and settings groups. The groups are a tab menu, and a settings field is edited inside the selected group, such as Basic or Advanced. Structs keep the radio address and the fields that are not on the Settings screen. Addresses are hex in the form, shown as `0x0000`; the JSON stores a struct `seek` as `0x0000`. The JSON panel is that memory-map file. The protocol document keeps only its path |
| Read | `readMemory` exchanges, chunked reads, and CAT reads |
| Write | `writeMemory` exchanges, chunked writes, and CAT writes. Skip ranges are hex in the form, shown as `0x0000`; the JSON stores those addresses as numbers |
| Debug | Two clones of the radio. Name the channel or setting you change between the reads, with the original value and the new value. A side-by-side hex dump highlights the bytes that differ, which is where that field is stored. This comparison is not written into the protocol JSON |

The page header shows the driver name, a line such as `v1.0.0 · File uv5r.json` or `Installed driver`, and an **Unsaved changes** or **Saved to file** chip when they apply. **Open**, **Save**, and **More** sit in that header. **Open** offers **Installed driver…**, **Driver file…**, **New blank driver**, and **New from example**. **New from example** loads a short clone-style driver you can walk through. **Installed driver…** copies a module that is already installed, including the channel schema and the memory map, so the Channel and Memory tabs show that radio's fields. The Settings screen is the memory map. Opening a file or saving one links the draft to that path; installed drivers and the example are copies with no file until you save. **Save** writes the compiled driver JSON—the same document **Copy JSON** puts on the clipboard—back to the linked file, and asks where to save when there is none yet. **More** has **Save a copy as…**, **Copy JSON**, and **Show in Preferences → Drivers**. On the Driver page, **File → Save** (⌘/Ctrl+S) and **Save As…** (⌘/Ctrl+Shift+S) run the same actions. **File → Open Driver…** replaces **Open Memory…** while you are on Driver. Opening another driver with unsaved edits offers **Cancel** or **Discard changes and open**; quitting with an unsaved driver asks before discarding. If the linked file is gone, the header shows **File not found**, **Saved to file** turns off, and **Save** asks where to save. In the browser, **Save** downloads the file each time instead of writing a path.

## Debug a step

On Read or Write, the step list, the form, and the guide start at an even split between the form and the guide. Drag the dividers to change those widths. Drag a step or a byte by its handle to change the order. Select a step or use Previous and Next. What the computer sends, and what the radio is expected to answer, sits in its own section, apart from the help text. The sequence diagram draws the whole protocol, the same way the radio Driver tab does, and highlights the step that is open in the form. Choose a step in the diagram to open it.

Errors name the field that is wrong. A step with an error is left out of the JSON preview so the preview still parses. Warnings, such as a chunked read with no `$data`, stay in the JSON and are called out in the guide.

Placeholders:

| Token | Meaning |
| --- | --- |
| `$address` | Current chunk byte address |
| `$block` | Current chunk index |
| `$chunkSize` | Chunk size as one byte |
| `$length` | Payload length as one byte |
| `$data` | Chunk payload |

## Publish

Save the compiled protocol JSON into a module's `configs/` directory with **Save** or **Save a copy as…**. Copy the channel schema and the memory map from their tabs into the files beside it, and point the Setup paths at those files. Then follow [Build a radio driver](/developer/build-a-radio-driver) and [Publish a module](/developer/publishing-modules).
