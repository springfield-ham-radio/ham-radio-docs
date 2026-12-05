# Sniffer

The [ham-radio-sniffer](https://github.com/springfield-ham-radio/ham-radio-sniffer) process sits between your computer and the radio so you can capture clone-protocol bytes. HamBench talks to it over HTTP, installs and updates the binary from the desktop app, and records traffic on the **Sniffer** tab.

Turn on the header **Sniffer** tab under **Preferences → Developer → Sniffer tab**. You do not need an open radio card to use it.

## Local sniffer vs remote sniffer

HamBench splits setup into two places:

| | **Preferences → Sniffer** | **Sniffer** tab |
| --- | --- | --- |
| Role | Where the sniffer **program** runs: install path, version, HTTP port, or SSH host | **Capture** only: serial bridge, start/stop, traffic |
| **This computer** | **Install directory**, **HTTP port**, **Install**, status, **Open process log** | **Radio port**, **Advanced serial settings**, **Start capture** / **Stop capture** |
| **Another computer over SSH** | **Host**, **Port**, **Install directory**, **Start command**, **Install**, **Start on remote host** | **Computer port**, **Radio port**, **Baud rate**, **Bridge ports** |

### When to use which

- **Local (This computer):** HamBench and the USB programming cable are on the same machine. HamBench can create a virtual app port on macOS/Linux; on Windows you install a virtual COM pair yourself. Details: [Local sniffer](/guide/sniffer-local).
- **Remote (Another computer over SSH):** The programming cable is on another host (for example a Raspberry Pi in the shack) and HamBench runs on your laptop. You need a **second debug serial cable** from the HamBench computer to that host’s **Computer port**; no virtual COM ports on Windows. Details: [Remote sniffer](/guide/sniffer-remote).

## Preferences → Sniffer

Open **Preferences → Sniffer**. Only the packaged desktop app can **Install** and run version checks (the bundled sniffer binary is inside the app).

### Sniffer runs on

**Sniffer runs on** is a dropdown with two values:

- **This computer** — **Install directory** (default `~/ham-radio-sniffer`; on Windows that expands to `%USERPROFILE%\ham-radio-sniffer`) and **HTTP port** (default `3010`, loopback only for capture). There is no **Running** switch here; the **Sniffer** tab starts and stops the local process when you use **Start capture**. The sniffer binary is `ham-radio-sniffer` (`ham-radio-sniffer.exe` on Windows); **Open process log** reveals `sniffer.log` under the install directory.
- **Another computer over SSH** — **Host** (for example `192.168.1.10` or `pi@192.168.1.10`), **Port** (sniffer HTTP listen port, default `3010`), **Install directory**, and **Start command** (default `./ham-radio-sniffer`). The **Sniffer** tab reaches the API at `http://<host>:<port>`. SSH install and start use key or agent authentication only (`BatchMode=yes`); there is no password prompt.

Switching back to **This computer** keeps remote host, port, and start command saved.

### Install, status, and updates

| Control | Meaning |
| --- | --- |
| **Install** | Copies the sniffer binary from the HamBench bundle into the install directory (local copy or `scp` to the SSH host). |
| **Status** | **Host ready** / **Host not ready**, install badges, and **Running** / **Not running**. |
| **Update available** | Installed version differs from the binary shipped with this HamBench build; run **Install**. |
| **Sniffer update required for local capture** | Installed sniffer is below **0.1.1** (minimum for local capture). |
| **Open process log** | Shown only for **This computer**; opens `sniffer.log` under the install directory. |
| **Start on remote host** | Switch shown only for **Another computer over SSH**; starts or stops the sniffer on the remote host. |

**Start capture** on the **Sniffer** tab (local mode) also copies the bundled binary when the install directory is writable and the copy on disk is **missing or older** than the app bundle. It does **not** replace a newer sniffer you installed by hand. **Install** always overwrites with the bundled copy.

Remote SSH install picks a Linux binary from the bundle (`aarch64` or `x86_64` only). **Official HamBench releases** include **`ham-radio-sniffer-linux-aarch64`** for Raspberry Pi deploy on every platform; the Linux x64 installer also bundles **`ham-radio-sniffer-linux-x64`** for **x86_64** Linux remotes.

When you quit HamBench after it spawned the local sniffer for capture, the app calls `POST /api/sniffer/stop`, then terminates the process if needed.

## Sniffer tab (both modes)

The top line reads like `Sniffer: this computer · v0.2.0 · Change in Preferences` (or the remote hostname). Badges show connection state, sniffer version, **Capturing**, and packet count.

| Control | Local | Remote |
| --- | --- | --- |
| **Save capture** | Yes | Yes |
| **Open capture file** | Reveals the auto log path in Finder/Explorer after **Stop capture** | May enable when the API reports `logFile`, but the file is on the **remote host**—use **Save capture** or copy it with `scp` (see [Remote sniffer](/guide/sniffer-remote#capture-log-on-the-remote-host)) |
| **Open process log** | Local only | — |
| **Traffic** | Packets and **BAUD** markers | Same |

**Preferences → Serial ports** hides common macOS system devices from port lists on the Sniffer tab.

Disconnect [live CAT](/guide/cat) on a serial port before using that same port for sniffing.

## Capture files

In **local** mode HamBench passes an explicit log path when you **Start capture**. The sniffer holds packets in memory while the bridge runs and **writes JSON when the bridge stops**—that is, when you click **Stop capture** (local) or turn **Bridge ports** off (remote). The local auto-log path is `<install>/captures/sniffer-<timestamp>.json`; **Open capture file** reveals that path on disk after capture ends.

In **remote** mode HamBench does **not** send `logFile`. The sniffer uses its default name `radio-sniffer-<UTC-timestamp>.json` in the **remote install directory** (for example `~/ham-radio-sniffer` on the SSH host). **Open capture file** on the HamBench computer cannot reach that file; use **Save capture** or `scp` from the remote host.

**Save capture** exports a file with kind `springfield-ham-radio-sniffer-capture`, coalesced `packets`, and a SerialLogger `log`. Prefer `log` when comparing to a HamBench Read/Write serial log.

When the sniffer is **0.2.0 or newer**, captures may include a top-level `events` array with `type: "baud"` markers (not mixed into `SEND`/`RECV` entries). In **Save capture** output, baud markers may appear under `log.events`.

## Baud changes during HamBench Read/Write (local only)

Some radios switch baud during clone (for example Kenwood TH-D74 at 9600 then 57600). **Only in local capture**, when **HamBench’s own** Read/Write opens the app port (**Sniffer virtual port** on macOS/Linux, or your Windows **App port**), HamBench calls `POST /api/sniffer/baud` on the sniffer **before** the driver changes rate on that port, and once after open at your chosen programming baud.

- Requires sniffer **0.2.0 or newer**. An older install returns **404** from the baud API; the Sniffer tab shows **Sniffer baud follow may be unavailable** and prompts you to run **Install**. If the rate already matches, Read/Write at the programming baud may still succeed.
- The **Traffic** list shows **BAUD** rows (for example `radio 9600 → 57600`). Bridge diagnostics may show `radio` and `computer` baud when they differ.
- **Remote sniffing** does not follow baud changes. Third-party apps on the app port are not wired to the baud API.

## Windows forwarding fix (sniffer 0.2.0+)

Sniffer **0.2.0** fixes roughly **2 s per-chunk forwarding delays** on Windows virtual COM pairs (for example Eltima VSPD). Older sniffer builds could stall clone handshakes on Windows even when the pair worked. Use **0.2.0 or newer** on Windows for local capture.

## Version requirements

| Feature | Minimum sniffer |
| --- | --- |
| Local capture (virtual port / COM pair) | **0.1.1** |
| Live baud follow during HamBench Read/Write | **0.2.0** |
| Windows forwarding without multi-second stalls | **0.2.0** |

## Troubleshooting (both modes)

| Symptom | What to check |
| --- | --- |
| **Sniffer is not reachable** | Local: try **Start capture** again or **Open process log**. Remote: **Start on remote host** in Preferences, firewall on HTTP port, host reachable. |
| Bridge up, **0** bytes | Wrong port, cable, or radio off. Status shows **Computer open**/**closed** and **Radio open**/**closed** and byte counts. |
| **Save capture** disabled or empty | No traffic yet; run clone traffic first. |
| Install or start fails on SSH host | Host must be **64-bit** Linux (`aarch64` or `x86_64`). Writable install directory. HamBench runs **`ssh`** and **`scp`** from your computer (on Windows, install the **OpenSSH Client** optional feature). **Install** may show `Unsupported sniffer host architecture: …` or `This app does not include a Linux … sniffer binary …`. **Start on remote host** may show `Neither curl nor python3 is available to check …` from the remote start script. |

On the sniffer host: `SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer` logs every chunk as hex.

## See also

- [Local sniffer (this computer)](/guide/sniffer-local)
- [Remote sniffer (SSH)](/guide/sniffer-remote)
- [Raspberry Pi remote sniffer example](/guide/sniffer-remote-raspberry-pi)
- [Virtual COM ports on Windows](/guide/sniffer-windows-virtual-com)