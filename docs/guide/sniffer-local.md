# Local sniffer (this computer)

Use **Preferences → Sniffer → Sniffer runs on: This computer** when HamBench and the USB programming cable are on the same Windows, macOS, or Linux machine.

Overview and shared fields: [Sniffer](/guide/sniffer).

## Wiring

The sniffer owns the **radio port** (programming cable). Your clone software uses the **app port**. Bytes flow app ↔ sniffer computer port ↔ sniffer ↔ radio.

```mermaid
flowchart LR
  subgraph app_side [HamBench computer]
    RW[HamBench Read/Write or vendor app]
    AP[App port]
    SP[Sniffer port]
    RW --> AP
    AP <--> SP
  end
  S[ham-radio-sniffer]
  R[Radio USB programming cable]
  SP --> S
  S <--> R
```

### Port roles

| Role | Windows (tested example) | macOS / Linux |
| --- | --- | --- |
| **App port** — open in Read/Write or a vendor app | **App port (Windows COM)** e.g. `COM10` | **Sniffer virtual port** (`<install>/ports/vendor`) |
| **Sniffer port** — sniffer `computerPort` | **Sniffer port (Windows COM)** e.g. `COM11` | `<install>/ports/sniffer` (created automatically) |
| **Radio port** — real programming cable | **Radio port** e.g. `COM6` | `/dev/cu.*` or `/dev/ttyUSB*` |

Virtual pairs carry **bytes only**. They do not propagate baud, RTS, or DTR to the far side. Set initial baud on the Sniffer tab; HamBench coordinates baud on the real radio port when its Read/Write changes rate (sniffer **0.2.0+**).

Only one program should open the app port at a time.

## Steps on the Sniffer tab

1. Confirm **Sniffer runs on: This computer** under [Preferences → Sniffer](/guide/sniffer#preferences-→-sniffer). Run **Install** if status shows the sniffer is missing or older than the bundle.
2. On **Sniffer** tab: choose **Radio port** and refresh the list if needed.
3. Expand **Advanced serial settings** if you need a non-default **Baud rate**, **RTS**, or **DTR** (defaults are often 9600 with RTS/DTR asserted). An open radio card may prefill these once; the tab remembers its own values.
4. **Windows only:** install a virtual COM pair first ([Virtual COM ports on Windows](/guide/sniffer-windows-virtual-com)). Enter **App port (Windows COM)** and **Sniffer port (Windows COM)** before **Start capture**.
5. Click **Start capture**. HamBench starts the local sniffer if needed, opens the bridge, and shows the app port path with **Copy**.
6. In **Read** or **Write**, select **Sniffer virtual port** (macOS/Linux) or the app COM name (Windows). Run clone while the header **Sniffer** tab shows the **●** capturing badge.
7. **Stop capture** tears down the bridge, saves the capture log, and frees the radio port.

Leaving the Sniffer tab does not stop capture. Quitting HamBench stops a sniffer it spawned for capture.

## macOS and Linux

HamBench creates a bidirectional PTY pair under your install directory:

- `ports/vendor` — HamBench Read/Write (shown as **Sniffer virtual port**)
- `ports/sniffer` — passed to the sniffer as the computer port

You normally only pick **Radio port** in the UI. No `socat` is required for HamBench local capture.

Many macOS vendor apps only list **`/dev/cu.*`** devices. HamBench Read/Write is the supported path on the virtual port. If you run the sniffer by hand with `socat`, see [same-computer setup](https://github.com/springfield-ham-radio/ham-radio-sniffer/blob/main/docs/same-computer.md) in the sniffer repo.

## Windows

HamBench does not create COM ports. Pair two ports with third-party software, then map them to **App port** and **Sniffer port**.

**Install directory** `~/ham-radio-sniffer` expands to `%USERPROFILE%\ham-radio-sniffer`. **Install** copies `ham-radio-sniffer.exe` there; local capture logs go under `<install>\captures\`, and **Open process log** reveals `sniffer.log` in Explorer.

### Tested example

| Sniffer tab field | Value |
| --- | --- |
| **App port (Windows COM)** | `COM10` |
| **Sniffer port (Windows COM)** | `COM11` |
| **Radio port** | `COM6` |

The program being sniffed (vendor software or HamBench Read/Write) opens **`COM10`**. The sniffer bridges **`COM11`** to **`COM6`**. A typical signed pair is Eltima Virtual Serial Port Driver (COM10↔COM11). See the [comparison table](/guide/sniffer-windows-virtual-com).

Use sniffer **0.2.0 or newer** on Windows to avoid multi-second forwarding stalls on virtual COM pairs.

## Safety and status lines

While capture runs, the sniffer owns the programming cable. The **Safety** callout on the tab reminds you to use the app port only.

When capture is idle you may see:

- *Capture is off. Select a radio port, then turn on Capture to start the local sniffer.*
- *Capture is off. Turn on Start capture to start the local sniffer.*

While running:

- *Capture is running. Use the app port for HamBench Read/Write.*

Bridge diagnostics (when the bridge is up) include computer/radio open state, byte counts, write errors, modem warnings, and live `radio` / `computer` baud when reported.

## Baud follow (HamBench Read/Write only)

With capture running, HamBench Read/Write on the app port triggers sniffer baud updates in **local mode only**. The **Traffic** panel shows **BAUD** rows. If the installed sniffer is below **0.2.0**, install a newer copy under Preferences.

After a full page reload on Windows, in-app baud registration is lost until you **Stop capture** and **Start capture** again.

## Troubleshooting (local)

| Symptom | What to try |
| --- | --- |
| **Start capture** disabled on Windows | Enter both COM ports for the virtual pair. |
| **Sniffer update required** | Run **Install**; need **0.1.1+** for local capture, **0.2.0+** for baud follow and Windows forwarding. |
| **Sniffer baud follow may be unavailable** | **Install** sniffer **0.2.0 or newer**. |
| **Capture fault** / API not responding | **Open process log**; confirm HTTP port not in use. |
| Bytes stay **0** | Wrong **Radio port**, cable, or power; confirm **Radio open** in diagnostics. |
| Read/Write fails after baud switch | Sniffer too old or capture not running; vendor app on app port does not trigger baud follow. |