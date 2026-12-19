# Make release-candidate polish Implementation Plan

> **For Hermes:** Implement the scoped tasks below; preserve dirty work, do not commit/stage/reset, and keep tests inert.

**Goal:** A presentable Make flow combining the old preview/tool-plan simplicity with the new native workflow, technical information opt-in from Settings, and no duplicate confirmation popups.

**Architecture:** Preserve the private compiler, per-object blade schedule, physical command sequence, existing owner/source/calibration rechecks and explicit per-tool Go. Move confirmation UX into the intentional action button using an isolated-preload trusted-click receipt and a host-owned, frame/action/state-bound, expiring, single-use authorization scope. Do not accept renderer approval flags or silently return true from host approvals. Keep OS permissions, file dialogs and advanced destructive-operation safeguards.

**Tech Stack:** React/TypeScript, Electron context-isolated preload, Node AsyncLocalStorage, existing Python runtime (unchanged), Vitest/unittest, actual isolated Electron verification.

## Acceptance
- Mat preview and selectable Pen/Blade tool plan remain; normal tool cards show paths/passes, not raw pressure or firmware data.
- One visible primary action per current step; concise inline loading/tool-change instructions and accurate progress. No automatic connect, load, Go, retry, unload or restart.
- Persist `Show advanced info` in Settings, default false. Hide engineering/backend controls, native diagnostics, calibration editors and technical notes unless enabled. Preserve access, state/controller lifetime and current source invalidation.
- Remove normal Connect/Load/Go/Resume/End duplicate native message boxes. A deliberate button click is the single approval; preload checks `isTrusted`, an enabled `button[data-native-intent]`, and never exposes authorization IPC in the public bridge. Host consumes the receipt from the exact trusted frame, bound to current private state and action, within a short timeout, before invoking the existing service. Async confirmation callbacks consume only their own host scope. Synthetic clicks, no-receipt invocations, wrong frame/action, stale source/operation and replay fail closed.
- Keep macOS Bluetooth permission, import/export dialogs, unsupported-model safeguards, cleanup/fault behavior and separate tool-change Go.
- Do not touch the user's app, current design or any real device/session. Build a separate ARM64 artifact; no publishing or production-readiness claim from synthetic tests.

## Tasks
1. UI/settings slice: TDD the default/advanced visibility, persisted preference, clean tool cards, context-dependent action view and intent attributes. Modify only App.tsx, SettingsModal, NativeMakeModal/native-make-design, NativeJoySetupPanel, NativeJoyJobPanel, styles and their focused tests/new preference utility. No host/runtime edits.
2. Host/preload slice: TDD a small frame/action/binding/TTL/single-use gate with AsyncLocalStorage. Add isolated-preload trusted-click forwarding, private binding getters, and main IPC wrappers. Replace normal main confirmation dialogs with scoped approval plus existing blocker checks. Preserve legacy/advanced confirmations. Add real rejection tests for missing/stale/replayed/synthetic receipts and actor/IPC invariants.
3. Integrate: match `data-native-intent` tokens exactly: `connect`, `disconnect`, `job-start`, `job-go`, `job-resume`, `job-end`. Non-motion prepare/search/cancel/pause remain explicit but require no new confirmation. Recheck source/library and owner in the existing services after awaits. No renderer `approved` fields.
4. Verify: targeted tests, root `npm run check`, `git diff --check`, all inert SDK replays, exact compiled-main/frozen-worker loading and separate ARM64 package/signature. Exercise normal/advanced Settings and actual isolated Electron Make layout, hidden/reopened continuity, real trusted click vs synthetic click with inert IPC only. Use owned userData/sessionData/Documents paths; no live source/app restart.
5. Independent scoped review, final hash manifest, screenshots and completion/handoff. Report shipped artifact readiness separately from unperformed physical acceptance. No unrelated redesign or native protocol changes.
