# Virtual COM ports on Windows

HamBench **local** sniffer mode on Windows does not create COM ports for you. You install third-party software that provides a **virtual null-modem pair**: two COM names linked so bytes written to one appear on the other.

Map the pair in the Sniffer tab:

| HamBench field | Typical use |
| --- | --- |
| **App port (Windows COM)** | HamBench Read/Write or a vendor clone app (for example `COM10`) |
| **Sniffer port (Windows COM)** | Sniffer computer port (for example `COM11`) |
| **Radio port** | Real USB programming cable (for example `COM6`) |

[Remote sniffing](/guide/sniffer-remote) avoids virtual COM ports entirely: the debug cable is a real serial device on the sniffer host.

Prices and trial terms below were checked on vendor sites in **December 2026**. Do **not** disable **Secure Boot** or enable test signing to load unsigned drivers; use a commercially signed driver or remote mode instead.

## Driver signing and Secure Boot

Windows loads kernel-mode serial drivers only when their signature meets current policy. **Code 52** in Device Manager (“Windows cannot verify the digital signature for the drivers required for this device”) means the driver did not load.

- **com0com** ships test-signed or legacy cross-signed builds. In our testing, the standard unsigned driver failed with Code 52 with **Secure Boot on**, even with **Memory integrity** (HVCI) off.
- **Eltima Virtual Serial Port Driver (VSPD)** advertises digitally signed drivers and **worked in our testing** with Secure Boot left **on** (COM10↔COM11).

## Comparison (December 2026)

| Option | Cost / licence | Driver signing | Secure Boot on | Windows 11 | Create COM10⇔COM11 |
| --- | --- | --- | --- | --- | --- |
| [com0com](https://com0com.sourceforge.net/) 3.0.0.0 (standard) | Free, open source (GPL) | Test-signed (per project README) | **Failed in our testing** (Code 52) | Not listed; last release 2012 | From com0com’s **Setup Command Prompt**, run `setupc`: `install PortName=COM10 PortName=COM11` |
| com0com 3.0.0.0 “signed” zip (2017) | Free (GPL) | Cross-signed by CyberCircuits; **not** Microsoft WHQL | Publisher documents failure on Windows 10 1607+ unless Secure Boot is off; **not tested by us** | Publisher tested Win7/8 only | Same `setupc` command |
| [Eltima VSPD](https://www.virtual-serial-port.org/) Standard | **$89.95** one-time (vendor listing “starts from $89.95”); 14-day full trial | Vendor: drivers digitally signed | **Worked in our testing** | Yes (vendor: Win 7–11, ARM) | **Pair** → **Add pair**, set `COM10` and `COM11`, then **Create** |
| [HHD Free Virtual Serial Ports](https://freevirtualserialports.com/) | Free (non-commercial licence; vendor **free-version limitations**) | Vendor: signed (GlobalSign), user-mode | **Not tested by us** | Yes (vendor) | **Create Local Bridge** → **Create**. Vendor lists **no permanent devices** (bridges may not survive reboot) and **no custom device names**—COM10/COM11 naming is **likely unavailable** on the free tier. |
| [HHD Virtual Serial Port Tools](https://www.hhdsoftware.com/virtual-serial-port-tools) | **From $149.99 USD** (vendor prices page); free trial | Same family as above | **Not tested by us** | Yes (vendor) | **Create Local Bridge** → set both port names → **Create** |
| [Eterlogic VSPE](https://eterlogic.com/Products.VSPE.html) 64-bit | **$49.95 + VAT/TAX** Standard licence (vendor); evaluation key on request; 32-bit Windows build free without licence | Kernel driver; vendor tests Win 10/11 x64 and ARM64 | **Not tested by us** | Yes (vendor compatibility table) | **Device → Create → Pair** → choose COM10 and COM11 → **Finish**; use **File → Autostart** to reload after reboot |

For HamBench local capture with Secure Boot on, **Eltima VSPD** is the option verified in our lab. **com0com** may load only where Windows already accepts its signature; if you see Code 52, use a commercially signed driver or [remote sniffing](/guide/sniffer-remote) instead of weakening OS security.

## After you create a pair

1. Open **Device Manager** → **Ports (COM & LPT)** and confirm both names exist.
2. In HamBench **Sniffer** tab, enter **App port** and **Sniffer port** (disabled while capture runs).
3. Select **Radio port**, set baud if needed, **Start capture**.
4. Open **`COM10`** (or your app port) in HamBench Read/Write or vendor software.

Use sniffer **0.2.0 or newer** with Windows virtual pairs so forwarding does not stall for seconds between chunks. See [Local sniffer](/guide/sniffer-local).

## See also

- [Sniffer overview](/guide/sniffer)
- [ham-radio-sniffer same-computer setup](https://github.com/springfield-ham-radio/ham-radio-sniffer/blob/main/docs/same-computer.md) (loopback smoke tests, com0com examples)