# Worked example: Raspberry Pi remote sniffer

This walkthrough sets up **remote sniffing** with HamBench on a laptop or desktop and **ham-radio-sniffer** on a **64-bit Raspberry Pi**. It follows the same topology as [Remote sniffer (SSH)](/guide/sniffer-remote): the Pi owns the programming cable and the debug cable; HamBench talks to the sniffer over **HTTP** and **SSH**; clone traffic crosses a **real serial debug cable**, not a virtual COM pair.

## What you need

### Raspberry Pi and OS

| Assumption | Detail |
| --- | --- |
| Board | A **64-bit** Raspberry Pi (for example Pi 4 or Pi 5). HamBench **Install** only supports **`aarch64` / `arm64`** remotes, not 32-bit Raspberry Pi OS. |
| OS | **64-bit Raspberry Pi OS** (Bookworm or newer). Flash with Raspberry Pi Imager; enable SSH during imaging if you prefer. |
| Network | Pi and the HamBench computer on the same LAN (Ethernet or Wi‑Fi). You need **TCP port 22** (SSH, hardcoded in HamBench) and **TCP port 3010** (default sniffer HTTP **Port** in Preferences) from the HamBench machine to the Pi. |

### Cables (same roles as the remote guide)

1. **Programming cable** — USB programming interface for your radio, plugged into the **Pi**. On the **Sniffer** tab this becomes **Radio port** (devices listed from the sniffer’s `/api/ports` on the Pi).
2. **Debug cable** — Serial link between the **HamBench computer** and the **Pi**:
   - **Pi end:** USB‑serial adapter (FTDI, CP2102, etc.) plugged into the Pi → choose that device as **Computer port** on the Sniffer tab. UI description: *Debug cable between the computer and the sniffer*.
   - **HamBench end:** Another USB‑serial adapter (or built‑in serial port). Open this port in **HamBench Read/Write** or vendor clone software—not on the Pi dropdown lists.

The sniffer **bridges** the Pi’s **Computer port** and **Radio port** while **Bridge ports** is on. HamBench does not open serial ports on your laptop for remote capture except when **you** open the local end of the debug cable in Read/Write.

::: tip GPIO UART instead of a second USB adapter
Some builds use the Pi’s **GPIO UART** (`/dev/ttyAMA0` / `serial0`) as the debug port. That works if you free the UART from the login console (see [Disable the Pi serial console](#disable-the-pi-serial-console-gpio-uart-only)) and pick the stable path under `/dev/serial/by-id/`. This guide’s wiring steps assume **two USB cables on the Pi** (programming + debug) because that matches most shacks and avoids GPIO/console conflicts.
:::

### HamBench computer

Packaged **HamBench** (Tauri) on Windows, macOS, or Linux. **Install** and version checks require the desktop app. Windows and macOS builds bundle **`ham-radio-sniffer-linux-aarch64`** for Pi deploy; Linux x64 HamBench bundles **`linux-x86_64`** only (not needed for a Pi).

## Pi OS first steps

1. Boot 64-bit Raspberry Pi OS and complete initial setup (`pi` user or your own account—use that name in **Host**).
2. Update packages:

```bash
sudo apt update && sudo apt full-upgrade -y
```

3. Install tools the remote **start** script uses for health checks (at least one is required):

```bash
sudo apt install -y curl
```

`python3` is already present on Raspberry Pi OS; either `curl` or `python3` satisfies HamBench’s start script.

## Enable SSH and key login

HamBench uses **`ssh`** and **`scp`** with **`BatchMode=yes`** (no password prompts). Configure **public-key** auth before using **Install**.

On the **Pi**:

```bash
sudo systemctl enable --now ssh
```

On the **HamBench computer**, if you do not already have a key:

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519_hambench
ssh-copy-id -i ~/.ssh/id_ed25519_hambench.pub pi@192.168.1.50
```

Use your Pi’s IP or hostname. Confirm:

```bash
ssh -o BatchMode=yes pi@192.168.1.50 uname -m
```

Expect **`aarch64`**. If `BatchMode=yes` fails, fix keys before continuing.

On **Windows**, install the **OpenSSH Client** optional feature if `ssh`/`scp` are missing.

## Install `ham-radio-sniffer` on the Pi

### Option A — HamBench **Install** (recommended)

With **Sniffer runs on → Another computer over SSH** configured (see below), click **Install** in **Preferences → Sniffer**. HamBench runs `uname -m` on the Pi, uploads the bundled **`ham-radio-sniffer-linux-aarch64`** from the app, and saves it as:

```text
~/ham-radio-sniffer/ham-radio-sniffer
```

(chmod `+x`). Default **Start command** `./ham-radio-sniffer` runs that file.

### Option B — Build on the Pi

The [ham-radio-sniffer](https://github.com/springfield-ham-radio/ham-radio-sniffer) repo does **not** publish GitHub **Release** assets. CI on `main` builds a Linux ARM64 artifact named **`ham-radio-sniffer-linux-aarch64`**, but routine installs use HamBench **Install** or a local build:

```bash
sudo apt install -y build-essential pkg-config libudev-dev
git clone https://github.com/springfield-ham-radio/ham-radio-sniffer.git
cd ham-radio-sniffer
cargo build --release
mkdir -p ~/ham-radio-sniffer
cp target/release/ham-radio-sniffer ~/ham-radio-sniffer/ham-radio-sniffer
chmod +x ~/ham-radio-sniffer/ham-radio-sniffer
```

If you copy a binary from elsewhere, the install directory must contain an executable named **`ham-radio-sniffer`** (not only `ham-radio-sniffer-linux-aarch64`) unless you change **Start command**.

Verify:

```bash
~/ham-radio-sniffer/ham-radio-sniffer --version
~/ham-radio-sniffer/ham-radio-sniffer --list-ports
```

## Serial permissions and stable paths

### `dialout` group

The user that runs the sniffer (the SSH user) needs access to serial devices:

```bash
sudo usermod -aG dialout $USER
```

Log out and back in (or reboot) before capture.

### `/dev/serial/by-id/`

USB adapters get stable symlinks—prefer these when picking **Computer port** and **Radio port** or when filling **Manual computer path**:

```bash
ls -l /dev/serial/by-id/
```

Example lines (yours will differ):

```text
usb-Silicon_Labs_CP2102_USB_to_UART_Bridge_Controller_0001 -> ../../ttyUSB0
usb-FTDI_FT232R_USB_UART_DA12345 -> ../../ttyUSB1
```

After **Start on remote host** is on, refresh ports on the **Sniffer** tab or query:

```bash
curl -s http://127.0.0.1:3010/api/ports | python3 -m json.tool
```

Use the same path strings HamBench lists.

## Disable the Pi serial console (GPIO UART only)

Skip this if both **Computer port** and **Radio port** are **USB** adapters.

If **Computer port** is the GPIO UART, disable the serial login console so the sniffer can open the port:

```bash
sudo raspi-config
```

**Interface Options → Serial Port** — disable serial login shell, enable serial hardware (wording varies by Pi OS version). Or remove `console=serial0,115200` from `/boot/firmware/cmdline.txt` and adjust `/boot/firmware/config.txt` per [Raspberry Pi serial documentation](https://www.raspberrypi.com/documentation/computers/configuration.html#configuring-uarts).

Reboot and confirm the device appears in `/dev/serial/by-id/` or `--list-ports`.

## HamBench settings (Preferences → Sniffer)

Enable the header **Sniffer** tab under **Preferences → Developer → Sniffer tab** if it is not already on.

| Field | Example | Notes |
| --- | --- | --- |
| **Sniffer runs on** | **Another computer over SSH** | Dropdown label in the app. |
| **Host** | `pi@192.168.1.50` | Include `user@` when SSH is not your desktop username. Placeholder in UI: `192.168.1.10`. |
| **Port** | `3010` | Sniffer **HTTP** API port (default `3010`). **Not** the SSH port; SSH is always **22** and is not shown in Preferences. |
| **Install directory** | `~/ham-radio-sniffer` | Default; expanded on the Pi to `/home/pi/ham-radio-sniffer`. |
| **Start command** | `./ham-radio-sniffer` | Default; matches the installed binary name. |

Then:

1. Click **Install** until status shows the sniffer binary is present (badges **Host ready** when checks pass).
2. Turn **Start on remote host** **on**. Confirm **Running** and *Sniffer is running on the remote host. The Sniffer tab bridges through the HTTP API.*

The start script on the Pi sets `HOST=0.0.0.0` and `PORT=3010` (for a non-loopback SSH host), logs to `~/ham-radio-sniffer/sniffer.log`, and health-checks `http://127.0.0.1:3010/api/health`.

## Sniffer tab — first capture

| Field | Example |
| --- | --- |
| **Computer port** | Pi debug USB device from the list (e.g. `/dev/serial/by-id/usb-…`) |
| **Manual computer path** | Only if the list omits a path; placeholder `/tmp/sniffer-computer` |
| **Radio port** | Pi programming cable device |
| **Baud rate** | Match your radio (often `9600` to start) |
| **Bridge ports** | **On** to start remote capture |

On the **HamBench computer**, open **Read** or **Write** on the **local** USB‑serial port for the debug cable (for example `COM5` on Windows or `/dev/ttyUSB0` on Linux). Run a short clone or read. Watch **Traffic** on the **Sniffer** tab.

When finished:

1. **Save capture** on the HamBench computer (JSON export).
2. Turn **Bridge ports** **off** to stop the bridge and write the sniffer log on the Pi.
3. Turn **Start on remote host** **off** only after step 2 (see [Capture log on the remote host](/guide/sniffer-remote#capture-log-on-the-remote-host)).

## Where the capture log lands

Remote capture does not send `logFile` from HamBench. With default **Install directory**:

| Item | Location |
| --- | --- |
| Capture JSON | `~/ham-radio-sniffer/radio-sniffer-<UTC-timestamp>.json` on the **Pi**, written when **Bridge ports** turns **off** |
| Process log | `~/ham-radio-sniffer/sniffer.log` (stdout/stderr from **Start on remote host**) |
| Copy to laptop | **Save capture**, or `scp 'pi@192.168.1.50:~/ham-radio-sniffer/radio-sniffer-*.json' .` |

**Open capture file** in HamBench tries to reveal the path on the **laptop**; use **Save capture** or `scp` for the Pi file.

## Troubleshooting (Raspberry Pi)

| Symptom | What to check |
| --- | --- |
| **Host not ready** | `ssh -o BatchMode=yes pi@host uname -m` → `aarch64`; install directory writable; 64-bit OS (not 32-bit Pi OS). |
| `This app does not include a Linux … sniffer binary …` | Use HamBench for Windows, macOS, or Apple Silicon/Linux arm64 that bundles **`ham-radio-sniffer-linux-aarch64`**, or build on the Pi (Option B). |
| `Unsupported sniffer host architecture: …` | Only **aarch64** and **x86_64** remotes are supported; use 64-bit Raspberry Pi OS. |
| **Sniffer is not reachable** | **Start on remote host** on; `curl -s http://<pi-ip>:3010/api/health` from the laptop; allow **3010/tcp** on the Pi firewall if enabled. |
| **Permission denied** on serial | User in **`dialout`**; re-login after `usermod`. |
| Wrong or missing ports | `ls /dev/serial/by-id/`; unplug/replug USB; refresh port list on the Sniffer tab; swap **Computer** vs **Radio** if traffic is zero. |
| **0** bytes in **Traffic** | Clone app opened on the **HamBench** debug port, not the Pi; **Bridge ports** on; correct baud. |
| `Neither curl nor python3 is available to check …` | `sudo apt install curl` on the Pi. |
| Start fails | Read status text; `tail -n 50 ~/ham-radio-sniffer/sniffer.log` on the Pi. |
| Empty or missing capture JSON | Turn **Bridge ports** **off** before **Start on remote host** **off** so the bridge can flush the log. |

## See also

- [Remote sniffer (SSH)](/guide/sniffer-remote) — full remote reference
- [Sniffer overview](/guide/sniffer)
- [ham-radio-sniffer README](https://github.com/springfield-ham-radio/ham-radio-sniffer) — build requirements and `--list-ports`