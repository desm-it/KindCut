<p align="center">
  <img src="apps/desktop/build/icon.png" alt="KindCut logo" width="112" height="112">
</p>

<h1 align="center">KindCut</h1>

<p align="center">
  A local-first desktop design app for cards, decals, labels, and pen projects. Preview cut and pen layers on a real-size mat.
</p>

<p align="center">
  <a href="https://desm-it.github.io/KindCut/"><strong>Preview a Cricut Joy insert card</strong></a>
  ·
  <a href="https://github.com/desm-it/KindCut/releases/latest">Download latest release</a>
  ·
  <a href="#install">Install</a>
  ·
  <a href="#update">Update</a>
  ·
  <a href="#build-from-source">Build from source</a>
</p>

## Preview your first card

Making a card for a friend? The heart template shows where the colored insert peeks through, where four corner slots hold it, and where the pen writes “For you.”

1. [Install KindCut](#install). On the welcome screen, find **Or start from a template** and select **Insert card with heart**. It opens a medium 4.25 × 5.5 in insert card with its corner slots enabled.

2. Select “For you” and turn off **Single line (pen)** under **Text → More options**. Switch on **Fill (pen)** and choose **Lines** at **30%** density and **45°**. [See the pen settings and download the example card](https://desm-it.github.io/KindCut/#pen-fill).

   ![KindCut workspace with a red heart, four corner slots and diagonal green pen lines inside “For you”](docs/assets/readme-feature.png)

3. With the native backend active, **Start cut** opens **Ready to make**. The panel can connect to a paired Joy for setup. In **Plan**, hover over or tab to the pen and blade tiles to inspect the lettering, heart, and slots. Clear **Cut corner slots** to compare the preview, then close the panel before loading a mat.

Native Make supports the original Cricut Joy with compatible firmware on Apple silicon Macs and works without Design Space. The Windows build uses the separate SliceBug backend. Other cutter models and matless jobs are outside the native workflow. [Step-by-step card guide](https://desm-it.github.io/KindCut/) · [Native Make setup and limits](docs/native-joy.md)

## Why KindCut

KindCut is built for a simple flow: describe or import an idea, place it on a real-size mat, preview the layers, save the project locally, and prepare it for a cutter only when you are ready.

- **Beginner-friendly workspace** with clear tools for images, text, and basic shapes.
- **Local project files** so designs stay on your computer.
- **Layer preview** for cut and pen work before sending anything onward.
- **Text tools** with font choices, sizing, spacing, and pen-style options.
- **Image import** for SVGs, plus traced image workflows.
- **Bundled helper runtime** so release builds include the bridge needed for machine handoff.
- **No surprise hardware actions**. KindCut prepares and previews; the final action stays explicit.

## Development Note

KindCut is maintained by an experienced developer, but this codebase is intentionally 100% vibe coded / AI generated. Treat the source with the same practical curiosity that shaped it: review changes carefully, keep hardware actions explicit, and expect the project to improve through hands-on testing.

## Install

Download the latest release from the [KindCut releases page](https://github.com/desm-it/KindCut/releases/latest).

### macOS

1. Download `KindCut-...-arm64.dmg`.
2. Open the DMG.
3. Drag `KindCut` into `Applications`.
4. Open KindCut from `Applications`.

The [2.1.0 macOS build](https://github.com/desm-it/KindCut/releases/tag/2.1.0) is ad-hoc signed and lacks Apple notarization. macOS may ask for approval. Use the installer from the official release page.

### Windows

1. Download `KindCut-Setup-...exe`.
2. Run the installer.
3. Open KindCut from the Start menu or desktop shortcut.

Windows SmartScreen may flag the installer. If you see a warning, check that your download came from the official release page.

## First Run

Pick a language, then open a template, start a new project, or open a saved `.kindcut` file. Before device use, read the [current release notes](https://github.com/desm-it/KindCut/releases/latest) and check the setup requirements for your backend. Native Make can prepare project handoff locally. The legacy SliceBug workflow has its own helper setup. Loading, each tool start, and unloading remain separate actions.

## Diagnostics

KindCut writes production diagnostics to a local log file. Use **Open Logs Folder** from the app menu or workspace context menu to find `kindcut.log`, especially when testing helper setup or cutter handoff on Windows.

## Update

### macOS

1. Download the newest DMG from [Releases](https://github.com/desm-it/KindCut/releases/latest).
2. Quit KindCut.
3. Replace the old app in `Applications` with the new one.
4. Open KindCut again.

Your saved `.kindcut` files and local library stay separate from the app bundle.

### Windows

1. Download the newest setup `.exe` from [Releases](https://github.com/desm-it/KindCut/releases/latest).
2. Quit KindCut.
3. Run the installer.
4. Open KindCut again.

The installer updates the app while keeping local projects and settings in place.

## File Types

- `.kindcut` for editable KindCut projects.
- `.svg` for vector imports.
- `.png`, `.jpg`, and `.jpeg` for traced image workflows.

## Build From Source

Install dependencies:

```bash
npm ci
npm run setup --workspace @cricut-companion/joy-runtime
```

Run the development app:

```bash
npm run dev
```

Run checks:

```bash
npm run check
```

Build release artifacts:

```bash
npm run package:desktop:mac
npm run package:desktop:win
```

Native desktop packages must be built on their target operating system because the bundled helper runtime is frozen per platform. The GitHub release workflow handles that automatically for official releases.

## Release Builds

When a GitHub Release is published, the release workflow builds:

- macOS Apple silicon DMG and ZIP
- Windows x64 setup installer
- update blockmaps for both platforms

The generated files are attached to the release automatically.

## Project Layout

```text
apps/desktop/              Desktop UI and shell
packages/craft-core/       Project model, mats, materials, and validation
packages/svg-preflight/    SVG cleanup and safety checks
packages/ai-designer/      AI prompt contracts and output validation
packages/slicebug-bridge/  Helper command construction and subprocess boundary
docs/                      Product, release, and architecture notes
vendor/                    Ignored third-party helper checkout
```

## Safety

KindCut treats machine output as a deliberate final step. Tests and demos should use previews, command builders, or fakes. Do not trigger real hardware from automated tests.
