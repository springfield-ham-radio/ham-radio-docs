# Install a beta driver

A **beta driver** is a radio module whose version is `major.minor.patch-beta.<n>` (for example `1.0.0-beta.1`). Beta means less tested, not read-only. Official stable drivers stay on [Install radios](/guide/install-radios). Authors ship betas through the beta catalog or a hand-built zip ([Build a beta driver](/developer/beta-driver)). The catalog design is [ADR 0015](/developer/adr/0015-beta-channel-in-module-catalog).

HamBench fetches the beta catalog from GitHub Pages only when **Show beta drivers** is on or you already have a beta driver installed:

`https://springfield-ham-radio.github.io/radio-module-catalog/catalog-beta.json`

A failed beta fetch never changes the stable driver list.

## Turn on beta drivers

1. Open **Preferences → Drivers**.
2. Turn on **Show beta drivers**.

The first time, HamBench shows **Show beta drivers?** with a warning to back up your radio and report problems on GitHub. Confirm with **Show beta drivers**.

Turning the setting off hides the **Beta drivers** section and stops fetching the beta catalog, unless a beta driver is still installed. Installed betas stay on disk, keep updating, and keep **Switch to stable** available.

## Install from the beta catalog

With **Show beta drivers** on, scroll to **Beta drivers**. Each row shows a version and trust badges (**Official** or **Community**, plus **Beta**). Click **Install**, read **Install beta driver?**, then **Install beta**. The download is hash-checked like any catalog install.

Radios you already installed do not appear in **Beta drivers**. Use **Switch to beta** on the installed row instead.

## Switch between stable and beta

On an installed driver in **Preferences → Drivers**:

- **Switch to beta v…** appears when **Show beta drivers** is on, you are on the stable catalog build, and the beta catalog lists a newer beta for that model. Confirm **Switch to the beta driver?** with **Switch to beta**.
- **Switch to stable v…** appears on a beta row whenever a stable catalog entry exists for that model, even when that stable version is older than the beta (a deliberate downgrade). Confirm **Switch to the stable driver?** with **Switch to stable**. This stays available when **Show beta drivers** is off.

HamBench blocks **Switch to beta**, **Switch to stable**, and **Update** while a card for that model has a read or write in progress. Finish or cancel the transfer first.

After a switch, open cards for that model unload their memory and discard unsaved edits on those cards. The card stays open. Read from the radio again.

A stable install never moves to a beta through **Update**. **Update** only offers stable catalog versions on stable rows. On a beta row, **Update** picks the newer of the matching beta and stable catalog entries (beta updates until graduation).

When the stable catalog version is newer than your beta (for example stable `1.0.0` after beta `1.0.0-beta.4`), **Update** installs the stable driver and removes the beta. That is graduation.

## Read-only drivers

Beta is not read-only. A driver that cannot write memory sets `capabilities.memoryWrite` to `false` in its config. That can be true for a stable or a beta driver.

- On the installed row in **Preferences → Drivers**, the version line ends with **· Read-only** when the driver is read-only.
- On the radio card, **Write** and **Write to Radio** stay disabled. The tooltip is **This driver is read-only.**

## Badges

- Installed beta rows show a **Beta** badge (catalog or local zip).
- Catalog rows for a model with a beta installed show **Beta installed**.
- On a radio card header, HamBench shows **Beta** only when the installed driver is a beta. It does not repeat **Official** or **Community** there.

## Install from a file

**Install from file…** still accepts a beta zip an author sent you. The dialog is **Install beta driver?** with the file path, version, and `sha256:` digest. Click **Install beta**. That install is source `user` with a **Beta** badge, not **Unverified**. It does not update from the catalog until you **Update** or switch to a catalog build.

See [Install radios](/guide/install-radios) for other local files.

## When the beta catalog cannot load

If the beta catalog fetch fails, **Beta drivers** shows **Couldn't load the beta catalog**, the error detail, guidance, and **Retry**. Installed drivers and the stable catalog list are unchanged.
