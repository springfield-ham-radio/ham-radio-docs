# Remote sniffer (over SSH)

Use **Preferences → Sniffer → Sniffer runs on: Another computer over SSH** when the USB **programming cable** is attached to a different machine (for example a Linux box or Raspberry Pi) and you run HamBench on your laptop or desktop.

Overview and shared fields: [Sniffer](/guide/sniffer).

## Cables and topology

Remote sniffing does **not** use Windows virtual COM ports. You need **two serial links** on the sniffer host:

1. **Programming cable** — sniffer host ↔ radio (**Radio port** on the Sniffer tab).
2. **Debug cable** — **HamBench computer ↔ sniffer host** (**Computer port** on the Sniffer tab). This is the second cable from the machine where you run HamBench to the remote host’s UART/USB debug port.

```mermaid
flowchart LR
  subgraph laptop [HamBench computer]
    HB[HamBench]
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
  HB -->|HTTP traffic| S
  HB --- DBG
  DBG --- CP
  RP --- PROG
  PROG --- R
```

Traffic between HamBench and the sniffer uses **HTTP** to `http://<host>:<port>` configured in Preferences. HamBench does not tunnel serial over SSH; the debug cable carries the byte stream the sniffer bridges.

## Requirements

| Requirement | Detail |
| --- | --- |
| Sniffer host OS | **64-bit Linux** only for **Install** (`aarch64` / `arm64` or `x86_64` / `amd64`). 32-bit Raspberry Pi OS is not supported for bundled install. |
| SSH | Port **22**; public-key or agent auth only (`BatchMode=yes`). Include `user@` in **Host** when needed. |
| Remote tools | `bash`, and `curl` or `python3` for start health checks on the host. |
| Network | TCP to sniffer **Port** (default **3010**) from the HamBench machine; remote start binds `0.0.0.0` on non-loopback hosts. |
| HamBench desktop | **Install**, **Start on remote host**, and version checks require the packaged app. |

HamBench’s **Install** uploads the Linux binary that matches `uname -m` on the SSH host.

## Preferences → Sniffer (remote)

1. Set **Sniffer runs on** to **Another computer over SSH**.
2. **Host** — IP or name; use `pi@192.168.1.10` if SSH needs a username.
3. **Port** — HTTP listen port for the sniffer API (default `3010`), not the SSH port.
4. **Install directory** — default `~/ham-radio-sniffer` on the remote host.
5. **Start command** — default `./ham-radio-sniffer`.
6. Click **Install** when status shows the directory is ready but the binary is missing or outdated.
7. Turn **Start on remote host** **on** when install checks pass and you are ready. Turn it **off** to stop the remote process.

Status summaries include *Sniffer is running on the remote host. The Sniffer tab bridges through the HTTP API.* when the process is up.

Switching back to **This computer** keeps these values saved.

## Sniffer tab (remote capture)

When **Sniffer runs on** is remote, the tab shows the **Bridge** section instead of **Start capture**.

| Field | Description |
| --- | --- |
| **Computer port** | Debug cable between **this HamBench computer** and the sniffer host (listed from the sniffer’s `/api/ports` on the remote machine). |
| **Manual computer path** | Optional path when the list omits a PTY or COM device on the remote host. |
| **Radio port** | Programming cable on the sniffer host. |
| **Baud rate** | Initial UART speed for the bridge. |
| **Bridge ports** | **Switch that starts and stops remote capture.** It reflects whether the bridge is running (`status.running`). Turn **on** to call the same start path as local **Start capture** (HTTP `POST /api/sniffer/start`); turn **off** to stop the bridge. It is not an optional modem setting—it is how you run and end remote sniffing on the tab. Disabled when the sniffer is unreachable or required ports are missing. |

**Save capture** works like local mode. Use it to export JSON; remote mode has no separate local auto-log path on your laptop unless you set `logFile` via the API—the sniffer may still write a log on the remote host if configured at start.

Live **baud follow** during HamBench Read/Write applies to **local capture only**, not remote.

## Typical workflow

1. Wire debug cable HamBench PC → sniffer host **Computer port**, and programming cable sniffer host → radio.
2. **Preferences → Sniffer:** **Install**, then **Start on remote host** **on**. Confirm **Running** and **Host ready**.
3. **Sniffer** tab: select **Computer port** and **Radio port**, set **Baud rate**.
4. Turn **Bridge ports** **on** to start capture. Watch **Traffic** and diagnostics.
5. Run clone software on the HamBench side so bytes cross the debug cable into the sniffer’s computer port (vendor app or future HamBench path on that cable—not the local virtual app port).
6. **Save capture** when finished. Turn **Bridge ports** **off** to stop the bridge (the sniffer process may keep running until you toggle **Start on remote host**).

## Troubleshooting (remote)

| Symptom | What to try |
| --- | --- |
| **Host not ready** | SSH reachability, install directory writable, supported architecture. Read status bullet list under **Status**. |
| **Sniffer is not reachable** | **Start on remote host**, firewall on port **3010**, correct **Host**/**Port** in Preferences. |
| **Bridge ports** disabled | Select both ports; wait until **Connected** and sniffer version badge appear. |
| Install: unsupported architecture | Use 64-bit Pi OS or amd64 Linux. |
| Upload failed | `scp` with same SSH keys; path and permissions on install directory. |
| Start fails | Remote `sniffer.log` tail is included in error text when start script fails. |
| 0 bytes | Wrong **Computer** or **Radio** port on the **remote** host; debug cable not carrying traffic. |

For deep serial logging on the host: `SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer` in the install directory.