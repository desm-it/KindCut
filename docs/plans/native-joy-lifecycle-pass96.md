# Remaining native Joy lifecycle implementation — pass96

> **For Hermes:** Execute with TDD and exact scoped independent review. Do not commit or operate hardware. Prepare the next pen test only after software acceptance.

**Goal:** Add bounded pause/resume and truthful interrupted-job recovery, and prepare a measurable pen trial without claiming physical calibration or stopped motion.

**Architecture:** Keep one existing worker lease and immutable program. Pause is explicitly a host queue pause: after the in-flight response is consumed, stop enqueueing, use the existing source-bound read-only drain, retain the next-unsent record cursor, then monitor presence/cancel/deadline. No guessed firmware pause/clear/lift opcode. Resume requires the same healthy owner and a fresh trusted-host confirmation. Broken sessions cannot resume; durable history is observation only. Existing60-second job budget continues during pause.

**Tech stack:** Existing Python runtime/unittest, TypeScript main/preload/React/Vitest, private JSON journal, frozen worker and ARM64 Electron package.

## Task1 — verify source constraints before pause implementation

Read-only bounded task owns `workflow/host-queue-pause-source-pass96.md`. Reuse pass95 source records and identify any contradiction to retaining a normal Begin/data stream across read-only drain. Document pen contact, deadline, unsupported native pause flags and absent physical-stop guarantees. Do not replace unknown native firmware behavior with a new opcode.

## Task2 — truthful interrupted history (TDD; independent of pause source)

Files: `native-joy-job-journal.ts`, `native-joy-job-ipc.ts`, `preload.ts`, controller/view and corresponding tests.

- Write failing tests for saved ACTIVE journal after restart: show last-known phase/counts with machine state UNKNOWN, not completed, stopped or resumable.
- Add a separate read-only history/recovery summary rather than rewriting an active stored state into a fabricated retired worker response.
- Unknown connection delivery never authorizes replay or skipped geometry. Preserve report/export, require retiring existing owner and explicit new preparation/connection/loading/Go for a new attempt.
- Keep historical data from invoking any worker, transport, secret store or source compilation. Test symlinks, malformed records, no auto-resume, immutable history and terminal compatibility.

## Task3 — worker/executor queue pause (TDD after task1)

Files: `joy_job_executor.py`, `joy_job_task.py`, `joy_job_diagnostics.py`, actual executor/worker tests.

- Test pause requested during a receive: finish consuming that response; only then advance accepted cursor, drain and pause. No replay, configuration reset, extra End/Begin or new data while paused.
- Report pausing/paused as protocol states with all physical verification flags false. Pen may remain in contact; pause is not immediate stopping or a lift.
- Resume only matching operation on the same healthy retained session. Cancel/timeout/material loss while paused retires through existing guarded cleanup. Malformed/uncertain I/O remains close-only.
- Deadline continues during pause; test expiration and clock/callback failures. Unknown firmware pause/error feedback remains fail-closed, not automatically cleared.
- Test double pause/resume, terminal races and cancel-before-resume; control requests only signal the owner.

## Task4 — trusted authority and visible controls (TDD)

Files: job DTO/service/actor/IPC, main/preload, job controller/view and tests.

- Add pausing/paused phases without widening unrelated metadata. Metadata counters and identity remain monotonic; cyclic sending/draining/setup is still valid.
- Explicit Pause requests stop future queueing, not already-buffered motion. Resume uses a genuine host clearance/pen confirmation bound to operation, source/library, session and pause state after every await. Renderer booleans cannot approve it.
- Reject resume after cancel, disconnect, new connection, source/profile/calibration change or interruption. No automatic reconnect/replay.
- UI labels distinguish pause requested, protocol-drained pause, physical observation and deadline expiry. Show read-only interrupted history with export/restart guidance, not an actionable Resume.
- Keep live blades blocked and the1mmstippelfoto optimisation parked.

## Task5 — prepare the actual test artifact

Create an explicitly logical-frame SVG for a12-inch normal mat: orientation L,20mm square, separate50mm X/Y lines. Validate actual SVG→planner→compiler bounds and dimensions using tool calculations; do not guess physical placement/calibration, profile, pen pressure or material identity. Supply a measurement/observation form and staged test packet. Real pen/paper/preset must be confirmed before running; synthetic calibration is not a hardware option.

## Task6 — exercise, review and package

Run collected focused tests then root check/typecheck/build/diff. Extend the actual SDK→compiled-main inert replay with pause/resume/cancel and interrupted history. Verify frozen code matches source and absent-session denial, unchanged loading profile, CJS vendor import rewriting for every consumer, private diagnostic restart/export and relocation/signature. Exercise the actual isolated packaged UI with no hardware/secret reads and capture its real screenshot. Freeze exact hashes and obtain independent reviews after final fixes. Prepare one supervised pen trial; do not execute or enable blades.

## Acceptance

- [x] Source constraints documented for the bounded host-queue subset; native firmware-pause parity remains unresolved
- [x] Interrupted history truthful/read-only with no replay authority
- [x] Pause/resume cursor, in-flight, cancellation, deadline and stream-health tests pass
- [x] Trusted host and UI interlocks verified
- [x] Measurable pen SVG and observation sheet validated through actual GUI import/source/planner; actual pen/paper/preset still require confirmation
- [x] Full suite, compiled/frozen/app/package checks pass
- [x] Exact-hash independent review accepted
- [x] Fresh hardware approval remains outstanding

## Acceptance record

`docs/research/cricut-native/workflow/evidence/lifecycle-pass96/completion.json`:982tests, four actualSDK/compiledMain inert scenarios, actualfrozen/relocatedpackagedapp and sourceidentity checks, actualUI20/50mm geometry, threeacceptedreviews with21currentfilehashes. No hardware session or drawing was performed; source-bound host scheduling is not firmwarepause/physicalstop proof. Final four-file queued-dispatch hardening reran root982, packaging and actualGUIstartup. Fresh physical setup/material/pen/preset confirmation and one-test approval remain outstanding.
