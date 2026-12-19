# Native Joy configuration and application loading implementation plan

> **For Hermes:** Implement task-by-task with test-driven development and a separate independent review. Do not commit, operate hardware, or run vendor software.

**Goal:** Bind explicit, source-supported tool/material configuration first, then expose retained loading/alignment through KindCut's trusted app boundaries without enabling jobs or claiming physical validation.

**Architecture:** Keep pure configuration selection/validation distinct from body encoding and machine authorization. Retained loading uses the worker's existing exclusive operation lease; host controls must remain responsive during the host-Go wait without concurrent access to the device stream. The renderer supplies choices, never approval authority or physical-state assertions.

**Tech Stack:** Python runtime/unittest, TypeScript Electron IPC/service, React, Vitest, existing frozen-worker build.

## Scope and ordering

1. Complete the supported software configuration binding before implementing app activation. Read-only application discovery can occur concurrently.
2. Never fabricate calibration values, material presets, pressure units, firmware bounds, or completed physical calibration. Provisioning `materials.py` records are not craft-material presets.
3. Preserve source-plan schema2 / `kindcut_canvas_pt72_v1`; output candidate format1 remains separate. Keep cutting/job dispatch unsupported and all physical-validation claims false.
4. No physical execution in this work. Future app-initiated experimental loading must require a new trusted host confirmation, safe clearance and removed blade housing; never run at app startup.
5. Preserve all existing dirty/untracked work. No staging, commits, package installs, vendor/native-runtime execution or Bluetooth actions.

## Task 1 — establish the selected configuration input/consumer contract

**Files:** existing runtime `joy_tool_geometry.py`, `joy_pressure_curve.py`, `joy_pressure_table.py`, `joy_tool_calibration.py`; workflow `tool-mode-binding-pass75.md`, `client-configuration-pass78.md`, configuration evidence; new pure configuration module/tests only if justified by those consumers.

- Read the actual function signatures, mode selection and pinned field/unit evidence.
- Inventory exact pen/blade/mode bindings, selected pressure source and explicit calibration requirements. Distinguish known software units from physical measurements.
- Pick a concrete configuration API only after this discovery. No placeholder defaults or pretending an offline codec is a live configuration consumer.
- Add behavioral tests for explicit supported inputs, mode selection, nonfinite/bool/out-of-range rejection, missing calibration and unsupported routes. Run RED before implementation; missing-import errors alone are insufficient.
- Implement the minimal source-backed binding. Exercise the real configured compilation path and neighboring geometry/compiler tests; record GREEN and unresolved physical/calibration requirements honestly.
- Do not report tool/material configuration complete unless its declared effective output reaches the actual supported software consumer.

## Task 2 — expose a bounded retained-load worker operation

**Files:** `packages/joy-runtime/runtime/worker.py`, `joy_retained_loader.py`, `joy_alignment_session.py` as needed; new/existing runtime worker and retained-loader tests.

- Write failing tests through the real worker request API before implementation.
- Start loading only on explicit approved requests. Validate complete inputs before I/O.
- Support progress/status, host Go and cancel without accepting arbitrary opcodes, coordinates, job payloads, renderer material-presence claims or configuration overrides.
- Existing stdio server and Node client are single-request-at-a-time. Do not block that request until host Go: use bounded control requests and an owner-managed task, or another equally tested design. Only the owned task may touch the device stream.
- Retain the existing shared operation lease across measurement, fixed alignment, host Go and cleanup. Controls only signal the owner; competing device operations fail.
- Use actual source-backed device status for material presence. Do not substitute `lambda: True`, connection state or a renderer boolean for a presence observation. Preserve stream poisoning on uncertain I/O.
- Bound callback latency, deadlines, task shutdown/EOF and cancellation. Do not reconnect or replay. Report cleanup completion separately from physical stopped-motion proof.
- Define Go/end semantics explicitly: no job starts, and scope release must not be presented as guaranteed physical mat retention.
- Test the real measurement/alignment implementation with inert scripted peers, including material removal, cancellation, disconnect, framing errors and ownership races.

## Task 3 — wire the trusted main-process boundary

**Files:** `apps/desktop/src/shell/native-joy-service.ts`, `native-joy-ipc.ts`, `main.ts`, `preload.ts`; corresponding service/IPC tests and new focused test files as appropriate.

- Write RED tests for denied confirmation, forged renderer approval, untrusted senders, ownership changes during dialogs, stale responses after disconnect, and valid start/control/progress paths.
- Host confirmation must describe experimental movement, removed blade housing, clearance and no cutting. Recheck hardware ownership after confirmation.
- Validate and allowlist all worker output. Never expose raw diagnostics, keys or Bluetooth addresses in status messages.
- Preserve native/legacy exclusivity and invalidate asynchronous state on disconnect/disposal.
- The old roller-only mat command is not the retained loading/alignment workflow; keep the distinction visible.

## Task 4 — integrate deliberate UI controls

**Files:** `apps/desktop/src/components/panels/NativeJoySetupPanel.tsx`, `native-joy-controls.ts`, their tests; styles only if needed.

- Write RED tests for stage-dependent controls, no activation on mount, explicit experimental warnings, cancellation/progress, unmount and error handling.
- Add deliberate load/align, host-Go and cancel/release controls with truthful software-phase labels. Do not label ACK or status predicates as physically loaded/aligned/stopped.
- No manual Bluetooth-address entry and no automatic device access during visual verification.
- Verify the actual Electron UI with an inert fixture boundary, not a live machine, and capture a screenshot.

## Task 5 — integration, review and evidence

- Run focused runtime, service, IPC and UI tests, then root `npm run check` and `git diff --check`. Exercise the frozen worker's inert JSON route through the compiled Node service.
- Independently review exact changed files and the actual Python/JSON/TypeScript/IPC/UI bindings, using frozen hashes and explicit required coverage.
- Update `docs/research/cricut-native/HANDOFF.md`, `workflow/steps-1-2-acceptance.md` and a bounded evidence manifest with actual results.
- Report software integration separately from missing real calibration, physical loading/alignment verification and disabled cutting. Do not mark steps1–2 physically complete.

## Final execution checkpoint

- Delivered the bounded offline pen/draw precision configuration resolver and actual native settings-body consumer. No guessed presets/calibration or blade activation.
- Wired experimental loading/alignment through the real worker lease, serialized main service, session-bound IPC confirmation, preload and React controls. Browser-reproduced lifecycle defects were fixed and regression-tested.
- Final root check:749 tests, typechecks, renderer/shell/frozen-worker builds and diff check passed. Real Node/Python/inert-peer integration and compiled-client/frozen-worker inert checks passed.
- Independent worker, configuration/geometry and app software reviews passed with exact current hashes (the worker's later comment-only correction has identical AST/compiled code and was included in app review).
- Evidence: `docs/research/cricut-native/workflow/evidence/config-loading-pass81/verification.json`; updated acceptance contract and HANDOFF. Temporary test server stopped.
- Full step1 remains incomplete: blade integration and real calibration/material-preset provenance remain blocked. Physical step2 remains unverified. No hardware operation, native cutting, installation or commit was performed.
