# Worked example: Raspberry Pi remote sniffer

This walkthrough sets up **remote sniffing** with HamBench on a laptop or desktop and **ham-radio-sniffer** on a **64-bit Raspberry Pi**. It follows the same topology as [Remote sniffer (SSH)](/guide/sniffer-remote): the Pi owns the programming cable and the debug cable; HamBench talks to the sniffer over **HTTP** and **SSH**; clone traffic crosses a **real serial debug cable**, not a virtual COM pair.

HamBench connects to the sniffer host over **SSH** using **SSH port** in Preferences (default **22**, **1–65535**) for every `ssh` and `scp` call.

## What you need

### Raspberry Pi and OS

| Assumption | Detail |
| --- | --- |
| Board | **64-bit** models only for HamBench **Install**: Pi 3B, 3B+, 3A+, 4, 400, 5, 500, Zero 2 W, Compute Module 3 / 3+ / 4 / 5. **Not supported:** Pi 1, Pi Zero / Zero W (32-bit), Pi 2B v1.1. |
| OS | **64-bit Raspberry Pi OS** (Bookworm or newer). In Raspberry Pi Imager, choose the **64-bit** image, set your username (there is no default `pi` user anymore), and enable SSH if you like. |
| Network | Pi and HamBench on a **trusted LAN** (home/shack Wi‑Fi or Ethernet). HamBench needs reachability to the configured **SSH port** (default **22**) and to sniffer **HTTP Port** **3010** (Preferences default). Do **not** forward port **3010** on your router—the remote sniffer API has no authentication and can open serial ports. |

Confirm **64-bit userland** on the Pi after SSH works (`uname -m` alone is not enough on every board). HamBench **Install** checks only `uname -m`; if it disagrees with `dpkg --print-architecture`, reflash the **64-bit** image before **Install**.

### HamBench computer

Packaged **HamBench** (Tauri) on Windows, macOS, or Linux. **Install** and version checks need the desktop app. **Official HamBench releases** bundle **`ham-radio-sniffer-linux-aarch64`** for Pi deploy on every platform (Windows, macOS Intel and Apple Silicon, Linux x64 and arm64). A self-built HamBench that omits that file shows `This app does not include a Linux … sniffer binary …` on **Install**.

## Wiring (two USB adapters on the Pi)

Same roles as the [remote guide](/guide/sniffer-remote#cables-and-topology):

1. **Programming cable** — radio programming USB adapter plugged into the **Pi** → **Radio port** on the Sniffer tab.
2. **Debug cable** — serial link between the **HamBench computer** and the **Pi** → Pi end is **Computer port** (*Debug cable between the computer and the sniffer*). The laptop opens the **local** USB‑serial port in **Read/Write** or vendor software.

The sniffer **bridges** **Computer port** and **Radio port** while **Bridge ports** is on.

### Crossover and voltage

| Link type | How to wire |
| --- | --- |
| **USB‑TTL adapters** (FTDI, CP2102, etc.) on both ends | Crossover: **TX → RX**, **RX → TX**, **GND → GND** between the two adapters. Set both adapters to the **same logic level** (**3.3 V** is the safe default). **Do not** connect **VCC / 5 V** pins between adapters. **Never** pair a TTL adapter on one end with an **RS‑232** USB adapter on the other. |
| **RS‑232 USB adapters** on both ends | Use a **null‑modem** cable or adapter between the two RS‑232 ports (same crossover idea). |
| **Pi GPIO UART** (optional) | **3.3 V** USB‑TTL only. Adapter **TX → GPIO15 (pin 10)**, **RX → GPIO14 (pin 8)**, **GND → pin 6**. Raspberry Pi documentation states: *“All UARTs operate at 3.3 V; connecting to 5 V systems causes damage. For 5 V systems, use a level-shifter or a USB-to-3.3 V serial adaptor.”* Never connect RS‑232 levels or 5 V TTL to GPIO. |

This guide assumes **two USB cables on the Pi** (programming + debug) because that avoids GPIO/console conflicts. For GPIO UART, see [Disable the Pi serial console](#disable-the-pi-serial-console-gpio-uart-only).

```mermaid
flowchart LR
  subgraph laptop [HamBench computer]
    HB[HamBench Sniffer tab]
    RW[Read/Write or vendor app]
    LAP[USB-serial on laptop]
    RW --> LAP
  end
  subgraph pi [Raspberry Pi]
    S[ham-radio-sniffer HTTP]
    CP[Computer port]
    RP[Radio port]
    S --- CP
    S --- RP
  end
  DBG[Debug cable crossover TTL or null-modem]
  PROG[Programming USB]
  R[Radio]
  HB -->|SSH install/start| S
  HB -->|HTTP 3010| S
  LAP --- DBG
  DBG --- CP
  RP --- PROG
  PROG --- R
```

## Pi OS first steps

1. Boot **64-bit** Raspberry Pi OS and sign in as the user you chose in Imager.
2. Update packages:

```bash
sudo apt update && sudo apt full-upgrade -y
```

3. Install `curl` for start health checks (or rely on `python3`, which is already on Raspberry Pi OS):

```bash
sudo apt install -y curl
```

## Enable SSH and key login

HamBench runs **`ssh`** and **`scp`** with **`BatchMode=yes`** (no password prompts). Use a key HamBench will pick up: default `~/.ssh/id_ed25519`, **`ssh-agent`**, or **`~/.ssh/config`** that matches the **same host string** you type in HamBench (see below).

On the **Pi**:

```bash
sudo systemctl enable --now ssh
```

### macOS / Linux — default key file

Skip `ssh-keygen` if `~/.ssh/id_ed25519` already exists (do not overwrite an existing key).

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519
```

Press **Enter** twice at the passphrase prompts for an **empty passphrase** (required for `BatchMode` unless you use **`ssh-agent`** with `ssh-add`).

```bash
ssh-copy-id <username>@192.168.1.50
```

Confirm on the **Pi** (same path HamBench uses):

```bash
ssh -o BatchMode=yes <username>@192.168.1.50 "uname -m; dpkg --print-architecture"
```

Expect `aarch64` and `arm64`.

### Alternative — existing key via `~/.ssh/config`

**Host** in HamBench must stay a **real address** (`<username>@192.168.1.50` or `<username>@raspberrypi.local`) because the app also builds the sniffer **HTTP** URL from that field. An SSH config **alias** alone (for example `Host pi-sniffer`) breaks the Sniffer tab unless that name resolves on your LAN.

Match the **IP or hostname** you put in HamBench:

```sshconfig
Host 192.168.1.50
  User <username>
  IdentityFile ~/.ssh/<your-existing-key>
```

Keep **Host** in Preferences as `<username>@192.168.1.50`.

### Windows (PowerShell)

Install the **OpenSSH Client** optional feature. Skip `ssh-keygen` if `%USERPROFILE%\.ssh\id_ed25519` already exists.

```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\id_ed25519"
```

Press **Enter** twice for an empty passphrase at the prompts.

```powershell
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh <username>@192.168.1.50 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
ssh -o BatchMode=yes <username>@192.168.1.50 "uname -m; dpkg --print-architecture"
```

(`ssh-copy-id` is not included in Windows OpenSSH.)

## HamBench settings (Preferences → Sniffer)

Enable the header **Sniffer** tab under **Preferences → Developer → Sniffer tab** if it is not already on.

| Field | Example | Notes |
| --- | --- | --- |
| **Sniffer runs on** | **Another computer over SSH** | Dropdown label in the app. |
| **Host** | `<username>@192.168.1.50` | Username from Imager plus IP or LAN hostname. Must be reachable for **HTTP** as well as SSH—not an SSH-config alias only. Placeholder in UI: `192.168.1.10`. |
| **Port** | `3010` | Sniffer **HTTP** API only (default `3010`), not SSH. |
| **SSH port** | `22` | Pi `sshd` port; used for every `ssh`/`scp` from HamBench. |
| **Install directory** | `~/ham-radio-sniffer` | On the Pi, expands to `/home/<username>/ham-radio-sniffer`. |
| **Start command** | `./ham-radio-sniffer` | Default. |

Save these values before **Install** below.

## Install `ham-radio-sniffer` on the Pi

### Option A — HamBench **Install** (recommended)

With SSH keys working and the settings above saved, click **Install** once when status shows the directory is ready and the binary is missing or outdated. HamBench runs `uname -m` on the Pi, uploads bundled **`ham-radio-sniffer-linux-aarch64`**, and saves:

```text
~/ham-radio-sniffer/ham-radio-sniffer
```

(chmod `+x`). Wait for **Host ready**, then turn **Start on remote host** **on**. Confirm **Running** and *Sniffer is running on the remote host. The Sniffer tab bridges through the HTTP API.*

Each **Start on remote host** **on** truncates `~/ham-radio-sniffer/sniffer.log` on the Pi. Copy or read that file before restarting if you need the previous log.

The remote start script exports `HOST=0.0.0.0` and `PORT=3010` (default bind), appends process output to `sniffer.log`, and health-checks `http://127.0.0.1:3010/api/health`.

### Option B — Build on the Pi

The [ham-radio-sniffer](https://github.com/springfield-ham-radio/ham-radio-sniffer) repo does **not** publish GitHub **Release** assets. CI builds **`ham-radio-sniffer-linux-aarch64`** on each `main` run; routine installs use HamBench **Install** or a local build.

The crate needs **Rust 1.85+** (`rust-version` in `Cargo.toml`). Debian/Raspberry Pi OS `apt` Rust is too old—use **rustup**:

```bash
sudo apt install -y build-essential pkg-config libudev-dev git curl
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
rustc --version   # must be >= 1.85
git clone https://github.com/springfield-ham-radio/ham-radio-sniffer.git
cd ham-radio-sniffer
cargo build --release
mkdir -p ~/ham-radio-sniffer
cp target/release/ham-radio-sniffer ~/ham-radio-sniffer/ham-radio-sniffer
chmod +x ~/ham-radio-sniffer/ham-radio-sniffer
```

If you copy a binary from elsewhere, name it **`ham-radio-sniffer`** in the install directory unless you change **Start command**.

Verify:

```bash
~/ham-radio-sniffer/ham-radio-sniffer --version
~/ham-radio-sniffer/ham-radio-sniffer --list-ports
```

## Serial permissions and port names

### `dialout` group

The SSH user must read/write USB serial nodes. Raspberry Pi OS often adds the first user to **`dialout`** already:

```bash
groups
```

If `dialout` is missing:

```bash
sudo usermod -aG dialout $USER
```

Log out and back in (or reboot) before capture.

### Map USB adapters with `/dev/serial/by-id/`

HamBench lists ports from the sniffer **`/api/ports`** API, which reports paths like `/dev/ttyUSB0`—not by-id strings. Use by-id to learn which adapter is which, then pick the matching **`ttyUSBn`** in the dropdown:

```bash
ls -l /dev/serial/by-id/
```

Illustrative names only (yours will differ; suffixes such as `-if00-port0` are common):

```text
usb-Silicon_Labs_CP2102_USB_to_UART_Bridge_Controller_0001-if00-port0 -> ../../ttyUSB0
usb-FTDI_FT232R_USB_UART_DA12345-if00-port0 -> ../../ttyUSB1
```

After **Start on remote host** is on, refresh the Sniffer tab port lists or run on the Pi:

```bash
curl -s http://127.0.0.1:3010/api/ports | python3 -m json.tool
```

**Manual computer path** accepts a path the dropdown omits (for example a GPIO device). **Radio port** has no manual field—pick from the list.

## Disable the Pi serial console (GPIO UART only)

Skip this when both ports are USB adapters.

Use **Interface Options → Serial Port** in `sudo raspi-config`: answer **No** to login shell over serial, **Yes** to serial hardware ([Raspberry Pi serial port](https://www.raspberrypi.com/documentation/computers/configuration.html#serial-port)). For UART details, see [Configure UARTs](https://www.raspberrypi.com/documentation/computers/configuration.html#uarts).

| Model | Typical **Computer port** path |
| --- | --- |
| Pi 3 / 4 (GPIO 14/15) | `/dev/serial0` → `ttyS0` (mini UART; primary UART on the header) |
| Pi 5 (3-pin **UART** debug header) | `/dev/serial0` → `ttyAMA10` |
| Pi 5 (GPIO 14/15 with `uart0-pi5` overlay) | `/dev/ttyAMA0` |
| USB debug adapter on Pi | `/dev/ttyUSB0` or similar in the Sniffer tab list |

GPIO UART does not appear under `/dev/serial/by-id/`. Use **`/dev/serial0`** (or `ttyAMA0` on Pi 5 GPIO) in **Manual computer path** if needed, then confirm with `--list-ports`. Reboot after raspi-config changes.

## Sniffer tab — first capture

| Field | Example |
| --- | --- |
| **Computer port** | `/dev/ttyUSB0` (debug adapter on Pi) |
| **Manual computer path** | `/dev/serial0` if using GPIO UART and the list omits it |
| **Radio port** | `/dev/ttyUSB1` (programming adapter) |
| **Baud rate** | Match your radio (often `9600`) |
| **Bridge ports** | **On** to start remote capture |

On the **HamBench computer**, open **Read** or **Write** (or vendor software) on the **local** debug USB‑serial port (`COM5`, `/dev/ttyUSB0`, etc.). Run a short clone or read; watch **Traffic**.

**Baud follow** during HamBench Read/Write works only in **local** capture, not remote. Radios that change baud mid-clone (for example Kenwood TH-D74) may not decode cleanly in remote mode.

When finished:

1. **Save capture** on the HamBench computer.
2. Turn **Bridge ports** **off** to flush `radio-sniffer-*.json` on the Pi.
3. Turn **Start on remote host** **off** only after step 2 ([Capture log on the remote host](/guide/sniffer-remote#capture-log-on-the-remote-host)). If another program holds HTTP port **3010**, HamBench reports *Another process holds the sniffer HTTP port; free it or change the port in Preferences.* and does not kill it.

## Where the capture log lands

| Item | Location |
| --- | --- |
| Capture JSON | `~/ham-radio-sniffer/radio-sniffer-<UTC-timestamp>.json` on the **Pi** when **Bridge ports** turns **off** |
| Process log | `~/ham-radio-sniffer/sniffer.log` (truncated each remote start) |
| Copy to laptop | **Save capture**, or from macOS/Linux: `scp '<username>@192.168.1.50:~/ham-radio-sniffer/radio-sniffer-*.json' .` Use PowerShell/WSL on Windows—the quoted glob works in bash, not in `cmd.exe`. |

After **Bridge ports** is **off**, **Open capture file** copies the Pi log over SSH into the app data folder and reveals it on the laptop (disabled while the bridge runs). Captures over **50 MiB** show *Capture is too large.*; use **Save capture** or `scp`.

## Troubleshooting (Raspberry Pi)

| Symptom | What to check |
| --- | --- |
| **Host not ready** | `ssh -o BatchMode=yes <username>@<host> "uname -m; dpkg --print-architecture"` → `aarch64` / `arm64`; writable `~/ham-radio-sniffer`. |
| `This app does not include a Linux … sniffer binary …` | Install from an **official** HamBench release, or build on the Pi (Option B). |
| `Unsupported sniffer host architecture: …` | 64-bit Pi OS on a supported board; not Pi Zero W 32-bit. |
| **Sniffer is not reachable** | **Start on remote host** on; `curl -s http://<pi-ip>:3010/api/health` from laptop; Pi firewall allows **3010/tcp** on the LAN only. |
| **Permission denied** on serial | `groups` includes **`dialout`**; re-login after `usermod`. |
| Wrong or swapped ports | `ls /dev/serial/by-id/`; match `ttyUSBn` in the dropdown; swap **Computer** vs **Radio** if needed. |
| **0** bytes in **Traffic** | Debug wiring crossover/null-modem; clone app on **HamBench** debug port; **Bridge ports** on; baud matches radio. |
| `Neither curl nor python3 is available to check …` | `sudo apt install curl` on the Pi. |
| Start fails | Status text; `tail -n 50 ~/ham-radio-sniffer/sniffer.log` **before** toggling start again. |
| Empty capture JSON | **Bridge ports** **off** before **Start on remote host** **off**. |

## See also

- [Remote sniffer (SSH)](/guide/sniffer-remote) — full remote reference
- [Sniffer overview](/guide/sniffer)
- [ham-radio-sniffer README](https://github.com/springfield-ham-radio/ham-radio-sniffer) — build requirements and `--list-ports`