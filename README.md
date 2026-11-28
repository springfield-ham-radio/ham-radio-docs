# ham-radio-docs

VitePress documentation for [HamBench](https://github.com/springfield-ham-radio).

- User guide: <https://springfield-ham-radio.github.io/ham-radio-docs/guide/>
- Developer docs: <https://springfield-ham-radio.github.io/ham-radio-docs/developer/>
- Radio manufacturers: <https://springfield-ham-radio.github.io/ham-radio-docs/developer/for-manufacturers.html>

## Install HamBench

Release binaries are not code-signed or notarized. HamBench is a hobby project, and there are no paid Apple or Microsoft certificates yet. Full install steps, including first launch, are in [Install HamBench](https://springfield-ham-radio.github.io/ham-radio-docs/guide/getting-started.html#unsigned-builds). You can also [build from source](https://github.com/springfield-ham-radio/ham-radio-ui#development).

### macOS

After you drag the app to **Applications**, Gatekeeper may say **“HamBench” is damaged and can’t be opened**, or that it **can’t be opened**. In Terminal:

```sh
xattr -dr com.apple.quarantine /Applications/HamBench.app
```

Or use **System Settings → Privacy & Security → Open Anyway**.

### Windows

On the SmartScreen prompt, choose **More info**, then **Run anyway**. Optionally, in PowerShell, from the folder that contains the installer:

```powershell
Unblock-File .\HamBench-*-Windows-x64.exe
```

```powershell
Unblock-File .\HamBench-*-Windows-x64.msi
```

### Linux

```sh
chmod +x HamBench-*-Linux-x64.AppImage
./HamBench-*-Linux-x64.AppImage
sudo apt install ./HamBench-*-Linux-x64.deb
sudo dnf install ./HamBench-*-Linux-x64.rpm
```

On arm64, use `Linux-arm64` in those file names.

## Develop

```bash
yarn install
yarn dev
```

Requires Node.js 26 (see `.nvmrc`). The site is served at `/ham-radio-docs/` to match GitHub Pages.

```bash
yarn build
yarn preview
```

## License

Released under the MIT License. Copyright (c) 2026 Bryan Hunt. See [LICENSE](LICENSE).