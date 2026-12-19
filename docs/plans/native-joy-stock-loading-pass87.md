# Sensor-driven native Joy loading implementation plan

> **For Hermes:** Implement task-by-task with TDD and independent final review. No commit unless Joel requests one.

**Goal:** Replace the misleading normal standalone Load mat button with app-owned stock-style sensor/blink/insertion/grip/Y-measurement/Y-and-X-alignment/retained-ready loading. No job or cutting.

**Architecture:** Reuse the reviewed retained measurement/alignment SDK, not a new packet recipe or vendor process. Propagate acknowledged per-phase callbacks into worker snapshots and trusted TypeScript state validation, and render precise instructions from those states. Isolate preparation timeout from an explicitly retained post-alignment ready state; keep actual device ownership and presence/fault/cancellation checks throughout. Physical behavior remains unverified until a separately approved test.

**Tech Stack:** Python owned worker/thread/state machine; Electron trusted IPC/TypeScript service; React controller/panel; Vitest/unittest; frozen Python worker and isolated packaged Electron.

## Requirements/evidence

- Latest user explicitly requests parity with SliceBug/stock Design Space: arm mat sensor, blink ready signal, insert mat, grip, align Y and X. KindCut stays standalone. Prior pass86 standalone0x84load only ACKed, did not grip; no further hardware attempt authorized. Real calibrated table frompass85 remains in separate durable profile; never overwrite it.
- Read AGENTS.md/HANDOFF.md and existing workflow source inventory before changing native recipes. Separate static source mapping, synthetic integration and actual physical verification.
- “Insert mat now” is allowed only after sensor-arm exchange has completed, not on initial start/loading phase or blinking alone. Never send a synthetic LED-on state as confirmation of real observed light.
- Normal Load mat routes to the full retained loader, never directly to native.mat('load'). No “load manually then Align” prerequisite. Keep raw standalone legacy command off the normal loading path.
- Preserve explicit host motion/housing approval, exact original-Joy selector/no fallback, exclusive owner, malformed-reply poisoning, cancellation/cleanup budgets, startup no effects, zero job API calls and flagsfalse. No connect/discovery/keys/motion against a real target during development.
- Ready means protocol flow reached retained wait, NOT physical alignment verified. It must not automatically time out into normal successful cleanup/unload after30seconds. Hold ownership while ready, monitor presence/cancellation with bounded individual I/O; release only on explicit end/cancel/fault. Never claim teardown guarantees stopped motion or physical mat ejection.

### Task1 — Source parity ledger (read-only)
Files: workflow/stock-loading-pass87-source-audit.md; existing runtime measurement/alignment sources; saved helper/slicebug source evidence. Trace actual caller order and identify missing preloaded checks, readiness failures, cleanup/eject branches, axis event mapping. Cite exact paths/functions and distinguish observed/inferred/unknown. No binary or target execution.

### Task2 — Python phase and retained-ready boundary (TDD)
Files: packages/joy-runtime/runtime/{joy_measurement_experiment,joy_retained_loader,joy_alignment_session,joy_loading_task}.py; related tests.
1. RED tests for no waiting-for-mat before arm ACK; exact stage order; actual retained loader/owner composition emits insertion/grip/Ymeasure/Yalignment/Xalignment/ready; no standalone84load; no stage regression after ready; no automatic successful close after original preparation timeout; cancel/fault/mat loss still retire safely and exclusive owner blocks competing requests.
2. Run targeted package .venv unittest discovery to see behavior failures, not import errors.
3. Add minimal callbacks and explicitly internal retained-ready option; preserve default historical APIs/tests and actual packet recipe. No guessed physical defaults or new motion opcodes. Continuous hold uses bounded per-I/O waits and cancellation/actual-presence checks, not infinite blocking I/O.
4. GREEN targeted and all Python tests. Report counters and failed checks.

### Task3 — Trusted service/IPC state (parent)
Files: apps/desktop/src/shell/{native-joy-service.ts,native-joy-loading-service.test.ts,main.ts,native-joy-ipc.ts}. Validate allowed phase progression with forward skips for polling, stale operation IDs and monotonic sequence. Use phases agreed with runtime/UI: loading_and_aligning (preparing), waiting_for_mat, gripped, measuring_y, aligning_y, aligning_x, waiting_for_go (retained ready), releasing; terminals unchanged. RED then GREEN tests for transitions, wrong-phase controls, no renderer-approved physical start. Host dialog describes whole no-job flow and wait for insertion cue; metadata-only startup unchanged.

### Task4 — Normal full loading UI (TDD, isolated owner)
Files: apps/desktop/src/components/panels/{NativeJoySetupPanel.tsx,native-joy-panel-controller.ts,*associated tests*}.
RED tests normal Load mat calls loadingStart, never mat('load'); only waiting_for_mat emits insertion instruction, blink is requested not sensor-proven; clear live stages through retained-ready; remove separate manual Load→Align prerequisite; no success on standaloneACK; active ownership disables other controls; cancellation is not emergency-stop proof. Keep advanced raw mat path out of normal UX. End loading session remains an explicit no-job action (not physical-unload guarantee). GREEN focused tests.

### Task5 — Integration/review/package
Run root npm run check and diffcheck. Freeze source manifest, independent safety/source review, recheck hashes. Exercise frozen worker with scripted/inert channel and full real worker/loader composition (no fabricated successful hardware outputs). Actual Electron UI smoke isolated from live device, using explicitly inert fixtures only when necessary and reporting that boundary. Rebuild/relocate/signature-check local ARM64package if production code changed. Never launch alongside active physical owner; current app is disconnected. Screenshot real UI and record packet capture gaps. Request a fresh empty-clamp supervised trial only after all declared software criteria pass; do not execute it now.
