# Worked example: Raspberry Pi remote sniffer

This walkthrough sets up **remote sniffing** with HamBench on a laptop or desktop and **ham-radio-sniffer** on a **64-bit Raspberry Pi**. It follows the same topology as [Remote sniffer (SSH)](/guide/sniffer-remote): the Pi owns the programming cable and the debug cable; HamBench talks to the sniffer over **HTTP** and **SSH**; clone traffic crosses a **real serial debug cable**, not a virtual COM pair.

HamBench connects to the sniffer host over **SSH port 22** (not configurable in the app today; a future release will add an SSH port setting).

## What you need

### Raspberry Pi and OS

| Assumption | Detail |
| --- | --- |
| Board | **64-bit** models only for HamBench **Install**: Pi 3B, 3B+, 3A+, 4, 400, 5, 500, Zero 2 W, Compute Module 3 / 3+ / 4 / 5. **Not supported:** Pi 1, Pi Zero / Zero W (32-bit), Pi 2B v1.1. |
| OS | **64-bit Raspberry Pi OS** (Bookworm or newer). In Raspberry Pi Imager, choose the **64-bit** image, set your username (there is no default `pi` user anymore), and enable SSH if you like. |
| Network | Pi and HamBench on a **trusted LAN** (home/shack Wi‑Fi or Ethernet). HamBench needs reachability to **SSH port 22** on the Pi and to sniffer **HTTP Port** **3010** (Preferences default). Do **not** forward port **3010** on your router—the remote sniffer API has no authentication and can open serial ports. |

Confirm the OS is really 64-bit (do not rely on `uname -m` alone—on some Pis it still prints `aarch64` when users accidentally flashed 32-bit userland):

```bash
dpkg --print-architecture    # expect: arm64
getconf LONG_BIT             # expect: 64
```

HamBench’s own **Install** check uses only `uname -m` on the Pi; if that ever disagrees with `dpkg --print-architecture`, fix the OS image before **Install**.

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
| **USB‑TTL adapters** (FTDI, CP2102, etc.) | Crossover: **TX → RX**, **RX → TX**, **GND → GND** between the HamBench adapter and the Pi adapter. Do not tie 5 V to the Pi. |
| **RS‑232 USB adapters** on both ends | Use a **null‑modem** cable or adapter between the two RS‑232 ports (same crossover idea). |
| **Pi GPIO UART** (optional) | Use a **3.3 V** USB‑TTL adapter only. Raspberry Pi documentation states: *“All UARTs operate at 3.3 V; connecting to 5 V systems causes damage. For 5 V systems, use a level-shifter or a USB-to-3.3 V serial adaptor.”* Never connect RS‑232 levels or 5 V TTL to GPIO pins. |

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

## HamBench settings (Preferences → Sniffer)

Enable the header **Sniffer** tab under **Preferences → Developer → Sniffer tab** if it is not already on.

Set these **before** **Install**:

| Field | Example | Notes |
| --- | --- | --- |
| **Sniffer runs on** | **Another computer over SSH** | Dropdown label in the app. |
| **Host** | `kf5ufj@192.168.1.50` | Username from Imager plus IP or hostname. Placeholder: `192.168.1.10`. |
| **Port** | `3010` | Sniffer **HTTP** API only (default `3010`), not SSH. |
| **Install directory** | `~/ham-radio-sniffer` | On the Pi, expands to `/home/<user>/ham-radio-sniffer`. |
| **Start command** | `./ham-radio-sniffer` | Default. |

Then:

1. Click **Install** once when status shows the directory is ready and the binary is missing or outdated. Wait for **Host ready** when checks pass.
2. Turn **Start on remote host** **on**. Confirm **Running** and *Sniffer is running on the remote host. The Sniffer tab bridges through the HTTP API.*

Each **Start on remote host** **on** truncates `~/ham-radio-sniffer/sniffer.log` on the Pi. Copy or read that file before restarting if you need the previous log.

The remote start script exports `HOST=0.0.0.0` and `PORT=3010` (default bind), appends process output to `sniffer.log`, and health-checks `http://127.0.0.1:3010/api/health`.

## Pi OS first steps

1. Boot **64-bit** Raspberry Pi OS and sign in as the user you chose in Imager (use that name in **Host**).
2. Update packages:

```bash
sudo apt update && sudo apt full-upgrade -y
```

3. Install `curl` for start health checks (or rely on `python3`, which is already on Raspberry Pi OS):

```bash
sudo apt install -y curl
```

## Enable SSH and key login

HamBench runs **`ssh`** and **`scp`** with **`BatchMode=yes`** (no password prompts). Use a key HamBench will actually pick up: the default path, an **ssh-agent**, or **`~/.ssh/config`**.

On the **Pi**:

```bash
sudo systemctl enable --now ssh
```

### macOS / Linux — default key file

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519
ssh-copy-id kf5ufj@192.168.1.50
```

Use an **empty passphrase** so non-interactive `BatchMode` works, or load your key in **`ssh-agent`** (`ssh-add`) if you use a passphrase.

Confirm (same defaults HamBench uses):

```bash
ssh -o BatchMode=yes kf5ufj@192.168.1.50 uname -m
dpkg --print-architecture
```

Expect `aarch64` and `arm64`.

### Alternative — existing key via `~/.ssh/config`

```sshconfig
Host pi-sniffer
  HostName 192.168.1.50
  User kf5ufj
  IdentityFile ~/.ssh/id_ed25519
  BatchMode yes
```

Set **Host** in HamBench to `pi-sniffer` or keep `kf5ufj@192.168.1.50` with the default `~/.ssh/id_ed25519`.

### Windows (PowerShell)

Install the **OpenSSH Client** optional feature, then:

```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\id_ed25519" -N '""'
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh kf5ufj@192.168.1.50 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
ssh -o BatchMode=yes kf5ufj@192.168.1.50 "uname -m; dpkg --print-architecture"
```

(`ssh-copy-id` is not included in Windows OpenSSH.)

## Install `ham-radio-sniffer` on the Pi

### Option A — HamBench **Install** (recommended)

With the Preferences above saved, click **Install**. HamBench runs `uname -m` on the Pi, uploads bundled **`ham-radio-sniffer-linux-aarch64`**, and saves:

```text
~/ham-radio-sniffer/ham-radio-sniffer
```

(chmod `+x`). **Start command** `./ham-radio-sniffer` runs that file.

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

Use **Interface Options → Serial Port** in `sudo raspi-config`: answer **No** to login shell over serial, **Yes** to serial hardware ([Raspberry Pi serial port](https://www.raspberrypi.com/documentation/computers/configuration.html#serial-port)). For UART pin assignments and Pi 5’s debug header, see [Configure UARTs](https://www.raspberrypi.com/documentation/computers/configuration.html#uarts).

| Model | Typical **Computer port** path |
| --- | --- |
| Pi 3 / 4 (GPIO header) | `/dev/serial0` → often `ttyS0` (mini UART) after console disabled |
| Pi 5 (3-pin **UART** debug header) | `/dev/serial0` → `ttyAMA10` by default |
| USB debug adapter on Pi | `/dev/ttyUSB0` or similar in the Sniffer tab list |

GPIO UART does not appear under `/dev/serial/by-id/`. Use **`/dev/serial0`** in **Manual computer path** if needed, then confirm with `--list-ports`. Reboot after raspi-config changes.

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
3. Turn **Start on remote host** **off** only after step 2 ([Capture log on the remote host](/guide/sniffer-remote#capture-log-on-the-remote-host)).

## Where the capture log lands

| Item | Location |
| --- | --- |
| Capture JSON | `~/ham-radio-sniffer/radio-sniffer-<UTC-timestamp>.json` on the **Pi** when **Bridge ports** turns **off** |
| Process log | `~/ham-radio-sniffer/sniffer.log` (truncated each remote start) |
| Copy to laptop | **Save capture**, or from macOS/Linux: `scp 'kf5ufj@192.168.1.50:~/ham-radio-sniffer/radio-sniffer-*.json' .` Use PowerShell/WSL on Windows—the quoted glob works in bash, not in `cmd.exe`. |

**Open capture file** reveals paths on the **laptop** only; use **Save capture** or `scp` for Pi files.

## Troubleshooting (Raspberry Pi)

| Symptom | What to check |
| --- | --- |
| **Host not ready** | `ssh -o BatchMode=yes user@host`; `dpkg --print-architecture` → `arm64`; writable `~/ham-radio-sniffer`. |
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