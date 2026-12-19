# Loaded-mat retention and subsequent pen actions — implementation plan

> **For Hermes:** Execute bounded vertical slices with TDD, actual integration and independent review; preserve dirty work and do not commit or operate hardware.

**Goal:** A completed pen action keeps the existing loaded/aligned mat session available for another explicitly approved action, rather than running release cleanup automatically; explicit End/Unload remains separate.

**Architecture:** Keep the same worker owner thread, non-reentrant lease, loaded scope, healthy stream guard, connection and physical-frame/calibration binding across completed actions. Publish `retained_ready` after the existing executor's confirmed protocol drain and wait without device traffic or automatic idle expiry. New immutable actions get increasing operation IDs and fresh Go; no reloading, reconnecting, replay or cross-session checkpoints. Existing fault/cancel/shutdown cleanup remains bounded and may move/eject; retention is not physical-stop proof.

**Tech Stack:** Existing Python/unittest, TypeScript privileged actor/service/IPC/React/Vitest, real inert framed SDK worker, frozen ARM64 Electron artifact.

## Completion

All five software tasks completed and verified.1006 root tests; actual five-case SDK/main inert pipeline; frozen/relocated ARM64 artifact; actual historical failure GUI; independent5+18-file reviews accepted and exact23 hashes verified. Physical multi-action retention remains untested and requires fresh approval. See `docs/research/cricut-native/workflow/post-draw-retention-pass98.md`.

## Evidence / tight loop

`workflow/evidence/post-draw-retention-pass98/first-failure-analysis.json` and original physical journal show20/20 ACKed records,1/1 drained passes, followed by `releasing`→abort68ff ACK→ED01 timeout. Failure is cleanup, not rejected geometry. Operator observed perfect objects and immediate ejection. Archive immutable original journal before any new action. New public worker regression must fail because normal drawing currently emits68ff/ED01 and retires instead of holding. No captured ACK reinterpretation or motor/settings change is needed.

## Task1 — runtime retention and new action IDs (TDD)

Own `runtime/joy_job_task.py`, `runtime/joy_job_diagnostics.py`, `tests/test_worker_job_api.py` (+one dedicated retention test if useful).

1. Add failing actual RuntimeService tests: after Go, `retained_ready`,active true,sessionRetired false,full counters,false physical flags; no68ff/ED01/close and lease still excludes legacy operations. Advancing the old job clock does not auto-release; idle wait emits no commands or growing raw events.
2. Keep the retained-load `with` scope around an action loop. Only normal success enters retained_ready. Cancellation/fault/end/close eventually exits through original guarded cleanup; do not remove it or add opcodes. No wire polling while idle: actual presence/error/stream health is rechecked after fresh Go before ANY next action data.
3. `job action:next` accepts original prepare-job inputs, canonical digest, `operationId` of currently retained action and bounded `jobTimeout`; it is metadata-only, with no motion approval flags and no loading deadline. Require a healthy same session/guard and exact source mat/frame/material/pressure-table binding. Reject blades and malformed/stale input before I/O. Increment operation ID, reset action counters/diagnostics/Go/pause, report waiting_for_go. Old Go/resume/pause IDs are invalid. Owner alone executes new program after fresh Go. Use dynamic diagnostic routing so old scope cleanup belongs to current action; no old poll can cross epochs because idle emits no wire traffic.
4. `job action:end` requires exact current operation ID,retained_ready and `endApproved:true`; signal owner, never send from control thread. Explicit End exits original scope and reports actual cleanup outcome. A cleanup failure after all passes drained must not be displayed as a drawing failure.
5. Exercise two DIFFERENT pen programs, same connection and one loader invocation, distinct operation IDs/diagnostics, no next data before new Go, no automatic repeat/reload/clear, and unchanged fault close-only behavior. Existing success tests must explicitly End after asserting retention rather than weaken assertions or silently auto-End inside a helper.

Run focused with `PYTHONPATH=packages/joy-runtime/runtime packages/joy-runtime/.venv/bin/python -m unittest discover -s packages/joy-runtime/tests -p test_worker_job_api.py -v`.

## Task2 — privileged actor (TDD, separate owning slice)

Own `native-joy-service.ts`, `native-joy-job-types.ts`, `native-joy-job-actor.test.ts` only.

1. Add active `retained_ready`, requiring full counters/jobStarted/false physical flags, live ownership retained. Keep `jobReserved` and live client.
2. `jobRetainedApprovalContext()` returns exact generation/operationId/deviceFingerprint only for healthy retained-ready owner. `startNextJob(request,ctx,beforeDispatch)` consumes private source validation inside existing job queue and rechecks ownership after await. Request is `op:job,action:next,operationId:<previous>,plan,settings,pressureResponsesHex,pressureRequests,programDigest,jobTimeout`; reset per-action private flags ONLY at validated next admission, then treat fresh worker operation ID/digest as a new start. Require new op ID > old; do not reopen transport or acquire another physical lease.
3. Extend `controlJob('end',true,ctx)` to validate retained context, send `endApproved:true` only after genuine host approval; preserve cancel/fault behavior.
4. Permit ONLY `configuration/prepare_job` in a separate OFFLINE compiler process while the live worker is retained-ready. No discovery/connect/status/calibration/transport/secret reads or new lease; do not reuse/close the live client. All other offline ownership restrictions remain. Test distinct compiler/live clients and that only compiler is retired.
5. Retained metadata must be source-authorized by prior Go and full drain, never unsolicited safe-state. StartNext rejects stale context, foreign material/mat/calibration and pending/cancelled ownership; preserve counter/identity checks within each action and session quarantine.

Run `npm test --workspace=@cricut-companion/desktop -- src/shell/native-joy-job-actor.test.ts` and typecheck.

## Task3 — main service/journal admission (parent TDD)

Files: `native-joy-job-service.ts` and its tests, journal tests as needed.

- Allow inspection preparation while retained-ready using the offline-only compiler and a separately stored loaded binding (original mat/material/calibration/fingerprint), not current editable source. Source edits invalidate prepared handles without ending/releasing the loaded owner.
- First Start remains normal approved load. Retained Start uses the `next` admission with a fresh immutable source and increasing worker ID, no load/discovery/reconnect. Keep genuine fresh drawing Go and dispatch-queue revalidation. Reject scene mat/material/calibration drift before I/O.
- Fence journal epochs while preflight/new admission is in flight: background old-action status must not contaminate the new report. Reset action flags/persistence only once new state is validated, preserve the previous action's report and its full capture. Tests release a delayed old status during next preflight.
- Add genuine confirmed End(defaultdeny) distinct from normal completion. Cancel/fault cleanup semantics stay visible, not a physical stop guarantee.

## Task4 — IPC/main/preload/UI (parent TDD)

- Closed no-argument `job-end` capability; genuine host message explains possible movement/ejection. No renderer approval fields.
- At retained_ready show successful protocol action and loaded session retained; show Prepare/arm next pen action plus explicit End/Unload, not another Load. Allow actual workspace edits, not arbitrary calibration/material changes. Never auto-start next or restore historical execution authority.
- Distinguish drawing result from cleanup error in archived physical report; use full drained-pass counters ONLY as protocol evidence and preserve actual cleanup error rather than suppressing it.
- Prevent accidental old Go/opaque-handle replay across operation IDs; keep live blades blocked. Preserve private/source provenance and all per-pass settings.

## Task5 — actual validation and release

- Focused TDD and existing suite, root typecheck/tests/build/diff; inspect counts programmatically.
- Extend actual SDK/compiled-main inert pipeline to two separately approved actions, exact one loading/grip sequence and no release until explicit End; stale source/Go, cancelled End confirmation, wrong mat/calibration and delayed journal epoch cases.
- Verify actual frozen source identity, unchanged motion/loading profile, signature/relocation and packaged authority; isolated actual GUI screenshot and denied-session paths. No real hardware commands during implementation.
- Exact-current-hash independent runtime and trusted-host reviews; update canonicalfive-step status and HANDOFF with real physical operator observations separated from protocol evidence.
- New physical test needs fresh approval; current mat already ejected. Do not rerun the successful job or change speed/geometry/pressure as part of this fix.
