# Remote sniffer (over SSH)

Use **Preferences → Sniffer → Sniffer runs on: Another computer over SSH** when the USB **programming cable** is attached to a different machine (for example a Linux box or Raspberry Pi) and you run HamBench on your laptop or desktop.

Overview and shared fields: [Sniffer](/guide/sniffer).

HamBench connects to the sniffer host over **SSH** using **SSH port** in Preferences (default **22**, **1–65535**) for every `ssh` and `scp` call.

**Worked example:** [Raspberry Pi remote sniffer](/guide/sniffer-remote-raspberry-pi) — 64-bit Pi OS, SSH keys, **Install**, USB debug cable, first capture, and log paths.

## Cables and topology

Remote sniffing does **not** use Windows virtual COM ports. You need **two serial links**:

1. **Programming cable** — sniffer host ↔ radio. Choose that device as **Radio port** on the Sniffer tab (ports come from the sniffer’s `/api/ports` on the remote host).
2. **Debug cable** — **HamBench computer ↔ sniffer host**. On the **remote** machine, pick the UART/USB device where the cable arrives as **Computer port** (UI description: *Debug cable between the computer and the sniffer*). On the **HamBench computer**, the clone program—including **HamBench Read/Write**—opens the **local** end of the same cable (for example a USB-serial adapter’s `COM3` or `/dev/ttyUSB0`). Bytes you send from the laptop cross the cable into the sniffer’s computer port.

```mermaid
flowchart LR
  subgraph laptop [HamBench computer]
    HB[HamBench Sniffer tab]
    RW[Read/Write or vendor app]
    LAP[USB-serial COM or /dev/tty]
    RW --> LAP
  end
  subgraph remote [Sniffer host over SSH]
    S[ham-radio-sniffer HTTP]
    CP[Computer port]
    RP[Radio port]
    S --- CP
    S --- RP
  end
  DBG[Debug cable]
  PROG[Programming cable]
  R[Radio]
  HB -->|SSH install/start| S
  HB -->|HTTP packets/status| S
  LAP --- DBG
  DBG --- CP
  RP --- PROG
  PROG --- R
```

Traffic between HamBench and the sniffer uses **HTTP** to `http://<host>:<port>` configured in Preferences. HamBench does not tunnel serial over SSH; the debug cable carries the byte stream the sniffer bridges between **Computer port** and **Radio port** on the remote host.

## Requirements

| Requirement | Detail |
| --- | --- |
| Sniffer host OS | **64-bit Linux** only for **Install** (`aarch64` / `arm64` or `x86_64` / `amd64`). 32-bit Raspberry Pi OS is not supported for bundled install. |
| HamBench computer | **`ssh`** and **`scp`** on your PATH; public-key or agent auth only (`BatchMode=yes`). Include `user@` in **Host** when needed. On Windows, enable the **OpenSSH Client** optional feature if install/upload commands fail. |
| Remote tools | `bash`, and `curl` or `python3` for start health checks on the host. |
| Network | **Trusted LAN** only: TCP from the HamBench machine to sniffer **Port** (default **3010**) and to the configured **SSH port** (default **22**). Remote start binds the sniffer HTTP listener on `0.0.0.0` by default—do not forward **3010** on your router (the API is unauthenticated). |
| HamBench desktop | **Install**, **Start on remote host**, and version checks require the packaged app. |

HamBench’s **Install** uploads the Linux binary that matches `uname -m` on the SSH host (`ham-radio-sniffer-linux-aarch64` or `ham-radio-sniffer-linux-x64` in the app bundle, installed as `ham-radio-sniffer` on the remote). **Official HamBench releases** include the **linux-aarch64** sniffer for Raspberry Pi deploy on every platform; the Linux x64 installer also bundles **linux-x64** for **x86_64** Linux remotes.

## Preferences → Sniffer (remote)

1. Set **Sniffer runs on** to **Another computer over SSH**.
2. **Host** — IP or name; use `pi@192.168.1.10` if SSH needs a username.
3. **Port** — HTTP listen port for the sniffer API (default `3010`), not the SSH port.
4. **SSH port** — SSH daemon port on the sniffer host (default `22`).
5. **Install directory** — default `~/ham-radio-sniffer` on the remote host.
6. **Start command** — default `./ham-radio-sniffer`.
7. Click **Install** when status shows the directory is ready but the binary is missing or outdated.
8. Turn **Start on remote host** **on** when install checks pass and you are ready. Turn it **off** to stop the remote sniffer (only processes tied to the **Install directory**). If another program holds the HTTP **Port**, status reports *Another process holds the sniffer HTTP port; free it or change the port in Preferences.* and leaves that process running.

Status summaries include *Sniffer is running on the remote host. The Sniffer tab bridges through the HTTP API.* when the process is up.

Switching back to **This computer** keeps these values saved.

## Sniffer tab (remote capture)

When **Sniffer runs on** is remote, the tab shows the **Bridge** section instead of **Start capture**.

| Field | Description |
| --- | --- |
| **Computer port** | Serial device on the **sniffer host** where the debug cable plugs in (listed from `/api/ports` on the remote machine). UI description: *Debug cable between the computer and the sniffer*. |
| **Manual computer path** | Optional path when the list omits a PTY or COM device on the remote host. |
| **Radio port** | Programming cable on the sniffer host. |
| **Baud rate** | Initial UART speed for the bridge. Remote capture does not send RTS/DTR from the tab (unlike local **Advanced serial settings**). |
| **Bridge ports** | Switch that **starts and stops** remote capture. It reflects whether the bridge is running (`status.running`). Turn **on** to call `POST /api/sniffer/start` with **Computer port**, **Radio port**, and **Baud rate** only (HamBench does not start a local sniffer process or pass `logFile` in this mode). Turn **off** to stop the bridge and flush the capture log on the remote host. Disabled when the sniffer is unreachable or required ports are missing. |

**Save capture** works like local mode and is the practical way to keep a JSON file on the HamBench computer.

Live **baud follow** during HamBench Read/Write applies to **local capture only**, not remote.

## Capture log on the remote host

Turning **Bridge ports** **on** starts the bridge with `POST /api/sniffer/start` but does **not** pass `logFile` from HamBench. The sniffer then writes its default capture file:

- **Filename:** `radio-sniffer-<UTC-timestamp>.json` (colons and dots in the timestamp are replaced with hyphens).
- **Directory:** the remote **Install directory** (default `~/ham-radio-sniffer`), because the start script runs `cd` there before `./ham-radio-sniffer`.
- **When:** the file is written when you turn **Bridge ports** **off**, not continuously during capture.

The API may report `logFile` in status while the bridge runs; **Open capture file** stays disabled until **Bridge ports** is **off** and the file is written. Then it copies the JSON over SSH into the app data folder and reveals the local copy. Captures over **50 MiB** return *Capture is too large.*—use **Save capture** or `scp` (for example `scp pi@192.168.1.10:~/ham-radio-sniffer/radio-sniffer-*.json .`).

Turn **Bridge ports** **off** to flush the capture log **before** you turn **Start on remote host** **off** in Preferences, or stop may interrupt the bridge while the log is still open.

## Typical workflow

1. Wire the debug cable: HamBench computer (USB-serial) ↔ sniffer host **Computer port**, and programming cable sniffer host ↔ radio.
2. **Preferences → Sniffer:** **Install**, then **Start on remote host** **on**. Confirm **Running** and **Host ready**.
3. **Sniffer** tab: select **Computer port** and **Radio port** on the remote lists, set **Baud rate**.
4. Turn **Bridge ports** **on** to start capture. Watch **Traffic** and diagnostics.
5. On the **HamBench computer**, open **Read/Write** (or vendor clone software) on the **local** serial port for the debug cable—not a local virtual app port. Run clone traffic so bytes cross the cable into the sniffer.
6. **Save capture** when finished. Turn **Bridge ports** **off** to stop the bridge and write the remote log. Only then turn **Start on remote host** **off** if you want to stop the sniffer process (see [Capture log on the remote host](#capture-log-on-the-remote-host)).

## Troubleshooting (remote)

| Symptom | What to try |
| --- | --- |
| **Host not ready** | SSH reachability, install directory writable, supported architecture. Read status bullet list under **Status**. |
| **Sniffer is not reachable** | **Start on remote host**, firewall on port **3010**, correct **Host**/**Port** in Preferences. |
| **Bridge ports** disabled | Select both ports; wait until **Connected** and sniffer version badge appear. |
| `Unsupported sniffer host architecture: …` | Remote CPU must be **aarch64** or **x86_64**. Use 64-bit Pi OS or amd64 Linux. |
| `This app does not include a Linux … sniffer binary …` | Use an **official** HamBench release (bundles **linux-aarch64** for Pi and **linux-x64** on the Linux x64 build), or build/copy the matching binary onto the remote host manually. |
| `Neither curl nor python3 is available to check …` | Install `curl` or `python3` on the sniffer host for start health checks. |
| Upload / `scp` failed | Confirm **OpenSSH Client** on Windows; same SSH keys as **Install**; writable **Install directory**. |
| Start fails | Remote `sniffer.log` tail is included in error text when start script fails. |
| 0 bytes | Wrong **Computer** or **Radio** port on the **remote** host; debug cable not carrying traffic; clone software not opened on the **HamBench** end of the debug cable. |

For deep serial logging on the host: `SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer` in the install directory.