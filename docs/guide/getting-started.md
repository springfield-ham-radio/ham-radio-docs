# Install HamBench

Installers for macOS (Apple Silicon and Intel), Windows, and Linux are on [GitHub Releases](https://github.com/springfield-ham-radio/ham-radio-ui/releases). macOS disk images end in `.dmg` and include **macOS-Apple-Silicon** or **macOS-Intel**. Windows files include **Windows-x64** and end in `.exe` or `.msi`. Linux x64 files include **Linux-x64** (`.AppImage`, `.deb`, or `.rpm`). Linux files for a 64-bit Raspberry Pi include **Linux-arm64**.

Packaged builds check that feed on launch and every few hours, download updates in the background, and prompt you to restart. Turn this off under **Preferences → Updates**.

## Unsigned builds

::: warning Unsigned installers
These builds are not code-signed or notarized. HamBench is a hobby project, and there are no paid Apple or Microsoft certificates yet. Gatekeeper on macOS and SmartScreen on Windows will warn you. The file is not corrupt. Leave it in place and use the steps below. You can also [build HamBench from source](https://github.com/springfield-ham-radio/ham-radio-ui#development).
:::

### macOS Gatekeeper

Safari and other browsers quarantine the download. After you drag **HamBench** into **Applications**, macOS may say **“HamBench” is damaged and can’t be opened**, or that it **can’t be opened** because the developer cannot be verified. Clear the quarantine flag on the installed app. The bundle name is `HamBench.app`.

```sh
xattr -dr com.apple.quarantine /Applications/HamBench.app
```

You can also allow it in **System Settings → Privacy & Security**. After an open attempt, choose **Open Anyway** next to the HamBench notice and confirm. Right-click → Open often does not dismiss the damaged dialog; the `xattr` command does.

### Windows SmartScreen

SmartScreen may block the `.exe` or the `.msi` as unrecognized. Choose **More info**, then **Run anyway**.

To remove the download mark in PowerShell, run the command that matches the installer you downloaded, from the folder that contains it:

```powershell
Unblock-File .\HamBench-*-Windows-x64.exe
```

```powershell
Unblock-File .\HamBench-*-Windows-x64.msi
```

### Linux

Make the AppImage executable, then start it. On arm64 (including a 64-bit Raspberry Pi), use `Linux-arm64` in the file name instead of `Linux-x64`.

```sh
chmod +x HamBench-*-Linux-x64.AppImage
./HamBench-*-Linux-x64.AppImage
```

Debian, Ubuntu, and Raspberry Pi OS. Apt also installs WebKitGTK, which draws the window:

```sh
sudo apt install ./HamBench-*-Linux-x64.deb
```

Fedora and other dnf systems. `dnf` installs dependencies the same way `apt` does:

```sh
sudo dnf install ./HamBench-*-Linux-x64.rpm
```

## Raspberry Pi

On 64-bit Raspberry Pi OS (Pi 3, 4, 5, and Zero 2 W), install the **Linux-arm64** `.deb`. Apt also installs WebKitGTK, which draws the window; see [Linux](#linux) above.

```sh
sudo apt install ./HamBench-*-Linux-arm64.deb
```

A programming cable still needs the `dialout` group. See [Linux serial port](#linux-serial-port).

## Linux serial port

A programming cable shows up as `/dev/ttyUSB0`, or another `ttyUSB` or `ttyACM` name. Linux opens that device only for members of the `dialout` group. Until your user is in the group, HamBench reports permission denied when you select the port.

```sh
sudo usermod -aG dialout "$USER"
```

Reboot so the desktop session picks up the new group. Plug the cable in again, then select that port for Read or Write. For other serial errors (missing port, timeout, cable chipsets), see [Radio won't connect](/guide/radio-wont-connect).

## First launch

1. Open HamBench.
2. If no drivers are installed, **Install radios** opens so you can pick official modules. Later, manage them under **Preferences → Drivers**.
3. Add each radio you own under **Preferences → Radios**, then open it on the Radio page and use **Read** or **Open** to load memory. To clone a radio you have not added yet, use **Read from Radio** on the empty Radio page, or **Radio → Read from Radio…** when no card is open.

See [Install radios](/guide/install-radios) and [Read and write memory](/guide/radio).

## Zoom

**View → Zoom In**, **Zoom Out**, and **Zoom to 100%** change the window scale. Each step is 20%, from 20% through 1000%.

On macOS the shortcuts are Command-= (or Command-+), Command-minus, and Command-0. On Windows and Linux they are Control-= (or Control-+), Control-minus, and Control-0. Pinch the trackpad, or hold Control and scroll, to zoom as well. Zoom lasts until you quit.