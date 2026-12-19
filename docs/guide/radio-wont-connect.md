# Radio won't connect

Read and Write, [Live CAT](/guide/cat), and APRS all open the same USB programming cable as a serial port. When connect fails, HamBench shows a short checklist in the progress dialog or on the **CAT** / **APRS** tab. Use this page for the full steps and platform notes.

## USB cables and chipsets {#usb-cables-and-chipsets}

Most programming cables are USB–serial adapters. HamBench labels the chipset in the serial port menu when it can (for example **FTDI** or **WCH CH340/CH341**). Match the cable to what you expect for that radio.

| Vendor ID | Typical chipset | Notes |
| --- | --- | --- |
| FTDI (`0x0403`) | FTDI | Widely supported; drivers are built into macOS and current Linux. Windows may need [FTDI VCP](https://ftdichip.com/drivers/vcp-drivers/) if the port never appears. |
| WCH (`0x1A86`) | CH340 / CH341 | Common on inexpensive cables. macOS and Linux usually work without an extra driver. On Windows, install the [WCH driver](https://www.wch.cn/downloads/CH341SER_EXE.html) if Device Manager shows an unknown device. |
| Silicon Labs (`0x10C4`) | CP210x | Built into macOS and Linux. On Windows, install [CP210x VCP](https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers) if needed. |
| Prolific (`0x067B`) | PL2303 | On **Windows 11**, some PL2303 adapters stop working after a driver update. In **Device Manager**, the port may show **This device cannot start. (Code 10)**. Try an FTDI or CH340 cable, or an older Prolific driver build from Prolific’s site—not a “counterfeit” label in Device Manager. macOS and Linux use their own drivers and are less affected. |
| STMicro (`0x0483`) | USB CDC | Often built-in on boards; behaves like a generic USB serial device. |

A cable that works for charging only, or a loose micro-USB connector, will never show a serial port. Try another USB socket on the computer (directly on the PC, not through an unpowered hub).

## Radio and cable (physical checks)

1. **Power** the radio on. Many models will not answer on the programming port while off.
2. **Seat the plug** on the radio side. Kenwood-style **2-pin** programming plugs and **TRS** plugs must click fully in; a half-seated TRS is a common cause of timeouts.
3. **Programming or clone mode** when the protocol requires it (for example Baofeng clone on power-up, or Kenwood **PROGRAM** mode for EEPROM). Follow the driver’s expected workflow on [Read and write memory](/guide/radio).
4. **Correct jack** on split radios. On a TM-D710, clone and CAT use the **PC** port on the **main body**, not the control-head COM jack unless the driver says otherwise.
5. **One owner per port.** If [CAT](/guide/cat) or **APRS** already holds the cable, Read and Write cannot open it until you disconnect the other session. See [Port busy](#port-busy).

## Port not found {#port-not-found}

HamBench reports this when the chosen serial port is not on the computer—often because the cable is unplugged, the OS has not finished enumerating USB, or the wrong name was picked.

1. Plug the programming cable into the computer and the radio, then wait a few seconds.
2. Open the port list again in the connect dialog (or **Refresh** on the Sniffer tab).
3. On **Windows**, open **Device Manager → Ports (COM & LPT)** and confirm a COM port appeared. Note the **COM number** and select it in HamBench.
4. If no port appears anywhere, try another cable or USB socket and see [USB cables and chipsets](#usb-cables-and-chipsets).

## Permission denied {#permission-denied}

The operating system blocked opening the serial device.

1. **Linux:** Your user must be in the `dialout` group. See [Linux](#linux) (full steps are in [Linux serial port](/guide/getting-started#linux-serial-port)). After `usermod`, **reboot** and plug the cable in again.
2. Close terminal programs, other HamBench tabs, or vendor software that may have opened the port exclusively.
3. On **macOS**, allow any privacy prompt for USB/serial access if the system shows one.

## Port busy {#port-busy}

Another session already has the serial port open.

1. On the same radio card, open the **CAT** tab and click **Disconnect** if a CAT session is active.
2. On **APRS**, disconnect or stop using the same port (including **Monitor only** when it holds the cable).
3. Quit vendor programming software, serial terminals, or a running [Sniffer](/guide/sniffer) capture on that port.
4. On Windows, only one app may use a given COM port at a time. Close the other program, then retry Read or Write.

[Read and write memory](/guide/radio#cat-busy-ports) labels CAT-busy ports in the connect dialog.

## No response {#no-response}

The port opened, but the radio did not answer in time (timeout). This is different from [Port not found](#port-not-found) and [Port busy](#port-busy).

1. Confirm the radio is **powered on** and the programming plug is **fully seated**.
2. Enter **programming / clone mode** if that model requires it before Read or Write.
3. Confirm the **manufacturer and model** in the dialog match the connected radio.
4. Pick the **programming port**, not a Bluetooth, debug, or built-in modem device. On macOS see [macOS](#macos); on Windows pick the COM port that appeared when you plugged **this** cable in.
5. Match **baud rate** when the driver lists more than one speed.
6. For Kenwood CAT connect failures, check the correct **PC jack** and baud rate on the [Live CAT](/guide/cat) page.

Save a log if the failure repeats; see [Save a serial log](#serial-debug-log).

## macOS {#macos}

- HamBench lists **`/dev/cu.*`** names for USB serial adapters. Each adapter also has a hidden **`/dev/tty.*`** twin; use the **`cu`** device HamBench shows.
- **Preferences → Serial ports** can hide built-in **Bluetooth** and **debug** ports so they do not clutter Read, Write, and CAT lists. You can add your own hide rules or **friendly names** for cables you recognize.
- If a port vanishes when you unplug the cable, that is normal. Plug in again and refresh the list.

## Windows {#windows}

- Ports appear as **`COM3`**, **`COM12`**, and so on. The number can change when you move the cable to another USB socket. Pick the COM port that appears when **this** cable is plugged in.
- **Prolific PL2303** adapters may fail with **Code 10** in Device Manager on Windows 11; see [USB cables and chipsets](#usb-cables-and-chipsets).
- Install the chipset driver from the vendor if Device Manager shows **Unknown device** under **Universal Serial Bus devices** instead of **Ports (COM & LPT)**.

## Linux {#linux}

- Programming cables usually appear as **`/dev/ttyUSB0`**, **`/dev/ttyACM0`**, or similar. HamBench hides **`/dev/tty.*`** Bluetooth twins the same way as on macOS when applicable.
- **Group membership:** opening the port requires the `dialout` group. Follow [Linux serial port](/guide/getting-started#linux-serial-port) (add user, reboot, replug). Do not duplicate those steps here—use that section as the source of truth.
- **udev:** if permissions still fail after `dialout`, a custom udev rule can set `MODE="0660", GROUP="dialout"` for your adapter’s `idVendor`/`idProduct`. That is optional; most installs only need `dialout` and a reboot.

## Save a serial log {#serial-debug-log}

When you [report a bug](https://github.com/springfield-ham-radio/ham-radio-ui/issues), attach a serial log and the text from **Copy details**.

1. Reproduce the failure once with the same radio, cable, and port.
2. In the failed **Read** or **Write** progress dialog, click **Save serial log**, or open the radio card **Debug** tab and use **Save serial log** there. CAT connect failures are also recorded on **Debug** when capture includes the handshake.
3. In the same dialog, click **Copy details** and paste that block into the GitHub issue.
4. Attach the saved `.json` log file to the issue.

The log contains raw SEND/RECV bytes and environment metadata. It does not include your channel names unless they were on the air during the capture.