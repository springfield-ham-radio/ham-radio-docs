# Documentation standards

HamBench docs are split in two:

- **[User Guide](/guide/)** — install the app, install radios, Read/Write, CAT, station log, channel library, stations and antennas, sniffer, license privileges
- **[Developer docs](/developer/)** — packages, protocol DSL, memory maps, radio modules
- **[Architecture decision records](/developer/adr/)** — why a layer, runtime, or public contract changed

Put operator-facing steps in the User Guide. Put JSON schemas, TypeScript APIs, and module authoring in Developer docs. Link across the two instead of duplicating.

Each concept should live in one place. When you change a protocol field or a UI flow, update that page in the same change.

## Principles

- No redundancy: one primary location, then cross-references
- Progressive disclosure: overview first, then specialized pages
- Examples should match shipping JSON and TypeScript

## Contributing

1. Check for existing content before adding a page
2. Link instead of copying
3. Keep the User Guide / Developer split
4. Run `yarn build` in `ham-radio-docs`. That checks the config reference against the vendored schemas and fails VitePress on a dead internal link.

The [What's new](/guide/whats-new) page is generated at build time from [`RELEASE_NOTES.md`](https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/RELEASE_NOTES.md) on ham-radio-ui `main`. Do not hand-edit `docs/guide/whats-new.md` in this repository. The GitHub Pages workflow refreshes it on every push to `main` and on a daily schedule.
