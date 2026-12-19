# Read and write memory

The **Radio** page programs clone-style and live-CAT memories. Live VFO, mode, power, and PTT are on the **CAT** tab when that radio's driver supports live control. See [Live CAT](/guide/cat).

## Your radios

Add each radio you use under **Preferences → Radios**. Give it a name, then choose the manufacturer, model, baud rate when the driver lists more than one, the serial port that cable usually uses, and its usual transmit power in watts. Antennas screwed onto that radio, such as a handheld whip, are listed under it. Install the model first under **Preferences → Drivers**. When the installed driver lists transmit bands, those bands are shown under the radio. The [station log](/guide/log) offers that radio only on a band in the list. Reinstall the driver after a module update so a new band list is picked up. **Remove** deletes the radio from Preferences; when its card has unsaved memory edits, the confirm dialog adds a sentence that those edits will be discarded.

On the Radio page, **Add radio** opens one of those radios as a card. Each card keeps its own memory. **Tabs** shows one radio at a time, with the others stacked behind the tab you pick. **Tile** places them side by side, so two radios on two serial cables can stay open together. Close a card from its header (**X**); that does not delete the radio from Preferences. With unsaved memory edits, HamBench asks **Close and discard unsaved changes?** before the card closes.

When no card is open, **Read from Radio** clones a connected radio without adding it under Preferences. The same dialog opens from the button on the empty Radio page and from **Radio → Read from Radio…**. Choose the installed model, the baud rate when the driver lists more than one, and the serial port. The memory opens on a guest card—a card with no entry under **Preferences → Radios**. The guest card header shows **Save radio** next to the name and model. **Save radio** opens the radio editor with manufacturer and model locked and name, serial port, and baud rate filled in from the clone. Saving adds the radio under **Preferences → Radios** and keeps the same card open with its memory and undo history. That save stores the radio profile (name, model, port, and baud rate), not the channel memory. Use **Save memory file** on the toolbar (the floppy button) to write a JSON memory file; **File → Save** and `⌘S` / `Ctrl+S` run the same action. While you edit channels, the header may show **· Unsaved changes** for the memory file. Closing a guest card without **Save radio** drops the guest card; unsaved memory on that card uses the same prompts as on saved radios (see [Unsaved memory edits](#unsaved-memory-edits)).

Read and Write use the radio on that card. The **CAT** tab is on that card only when its driver supports live control. The connect dialog starts on the saved serial port. Pick another port if this cable is plugged into a different adapter. The saved port does not change.

## Read and write

- **Read** reads memory from a connected radio.
- **Write** programs the loaded image back to the radio.
- **Open** and **Save** work with JSON memory files. On the card toolbar, **Save memory file** (the floppy) and **File → Save** write the current file when one is open; **File → Save As…** always asks for a destination. Shortcuts: `⌘O` / `Ctrl+O`, `⌘S` / `Ctrl+S`, `⇧⌘S` / `Ctrl+Shift+S`. In the desktop app, those three shortcuts reach the native **File** menu—the same as **Open Memory…**, **Save**, and **Save As…** from the menu.

**File** keeps **Open Memory…**, **Save**, **Save As…**, and **Show Backups**. **Radio**, the menu after File, has **Read from Radio…** (`⇧⌘D` / `Ctrl+Shift+D`) and **Write to Radio…** (`⇧⌘U` / `Ctrl+Shift+U`).

Until a memory is loaded, a radio card offers **Read from Radio** and **Open Memory**. On a card that already has unsaved memory edits, **Read from Radio** asks **Replace unsaved changes?** after you confirm the serial port, and **Open Memory** asks the same before the file picker.

Write uses the radio on that card. Read and Write open on the card's saved serial port and let you choose a different one. Baud rate comes from the radio in Preferences. **Radio → Read from Radio…** and **Radio → Write to Radio…** use the card you last clicked. With no card open, **Read from Radio…** opens the guest clone flow above.

On Linux, select `/dev/ttyUSB0` after a reboot that puts your user in the `dialout` group. See [Linux serial port](/guide/getting-started#linux-serial-port). If connect still fails, see [Radio won't connect](/guide/radio-wont-connect).

**Preferences → Serial ports** hides common macOS system devices from port lists. You can add extra names to hide. You can also give a system port a name, such as `usbserial-A50285BI` as "Kenwood cable". Read, Write, CAT, saved radios, and Sniffer show that name in the serial port selector. The system name stays on the menu item so you can still tell adapters apart.

## Unsaved memory edits

While channel memory is dirty, the card header shows **· Unsaved changes**. HamBench confirms before discarding those edits when you close a card, read or open over them, remove the radio from Preferences, or quit (see the sections above for close, read, open, and remove).

To quit when any open card has unsaved edits, HamBench lists the affected radios. **Cancel** keeps the app open; **Discard** quits. That prompt appears for `⌘Q` / `Ctrl+Q`, **HamBench → Quit HamBench**, **File → Quit**, and the window close button.

macOS **Dock → Quit**, and logging out or shutting down the OS, quit without that prompt.

**Current limitations:** unsaved edits are still discarded without a prompt when you change a radio's model under **Preferences → Radios**, remove a radio during onboarding, or restart to install an update HamBench downloaded.

## CAT-busy ports

While a [CAT](/guide/cat) session holds a serial port, Read and Write will not use that port. The dialogs label CAT-busy ports. Disconnect that session, or pick another adapter. See [Port busy](/guide/radio-wont-connect#port-busy).

## Debug

Every read and write captures serial bytes. Inspect traffic on the **Debug** tab, or **Save serial log** if the transfer fails.

The **Driver** tab shows the read/write protocol as a sequence diagram (or syntax-highlighted JSON) and the channel/settings memory maps.

**Radio → Hex Dump** shows the loaded image next to the memory map. Click a mapped byte to select that field.

## Settings

The **Settings** tab shows radio-wide options grouped by the driver. Pick a main group in the list (or the menu on a narrow window). Related fields in that group appear as headed sections in the panel. Groups, sub-groups, labels, and any warnings come from the radio’s memory map. Field and section descriptions appear as a help icon after the label. Boolean settings put the switch on the same row as the label. **Preferences → Appearance → Settings columns** controls how many fields appear per row (1–4; default 2). The same layout is used for radio-specific fields when you edit a channel.

## Channels on the radio

Click a channel in the Radio channels table to edit name, frequencies, tones, and radio-specific settings. Shift-click selects every channel from the last row you clicked through the row you Shift-click. Command-click adds or removes that one channel and leaves the rest of the selection in place. The same gestures work on a row or its checkbox. **Replace from library** copies a saved channel’s name, frequencies, and tones into that memory slot. The picker uses the same group tabs as the Channels page. Power, mode, scan, and other radio-specific settings stay as they are. Drag the grip to move a channel into another occupied slot. **Add channel** programs an unused slot. **Add from library** copies one or more saved channels into unused slots, in the order you select them. Radio-specific settings on those new slots use this radio’s defaults. **Remove** clears slots. **Save to library** copies selected memories into the [channel library](/guide/channels). On the Channels page, **Add to radio** asks which open radio should receive the selected channels.
