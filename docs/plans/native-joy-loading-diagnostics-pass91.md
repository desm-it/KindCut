# Native Joy loading diagnostics implementation plan (pass91)

> **For Hermes:** Implement task-by-task with TDD, hardware-free integration and independent final review. No commit unless requested.

**Goal:** Make the next original-Joy loading failure diagnosable from the app, without changing loading/motion/parser/cleanup policy.

**Architecture:** Capture bounded in-memory, loading-only SDK exchange/stage/error events in the worker; return them with loading snapshots. Trusted main validates, merges by sequence and persists a private per-attempt report outside the device-owner path. UI retains terminal failures and offers host-controlled export. No handshake/address/key logging or synchronous disk I/O in the device owner.

**Tech Stack:** Python SDK/worker + unittest; Electron main/IPC/preload and private filesystem journal + Vitest; React panel/controller; owned frozen runtime/package.

## Observed failure / scope

Pass90: operator saw blinking, initial grip, immediate reversal/ejection, and NO sideways carriage movement. Worker said operation1failed/retired; UI showed no error; exact failing exchange/stage was discarded. Root cause of reversal remains unknown. This work fixes observability, not the protocol by guess. No hardware, discovery, connection, keys or motion during implementation. Preserve real calibration and source-reviewed profile bytes. No retry or guard relaxation.

## Shared diagnostic DTO (version1)

`NativeJoyLoadingState.diagnostics` is optional for old/inert peers, present after a real operation starts. Snapshot:

```
{version:1,operationId:number,lastStage:string,
 failure:null|{stage:string,code:string,errorType:string},
 events:Event[],totalEvents:number,evictedEvents:number,captureIncomplete:boolean}
Event={seq:number,atMs:number,startedMs:number|null,
 kind:'stage'|'exchange'|'io_error'|'failure'|'cleanup'|'capture_gap',
 stage:string,txHex:string|null,rxHex:string|null,code:string|null}
```

- Sequence starts1; timestamps finite nonnegative host-monotonic milliseconds. `atMs` records stage/receive/failure time; `startedMs` records exchange-attempt time.
- `txHex` and `rxHex` are exact **clear framed** request / as-received reply bytes, before stripping/semantic validation. Include malformed replies and send/receive errors; do not relabel them as valid.
- Only the already-owned loading operation is observed. Never wrap initialization/discovery/calibration/key exchange. Allow only known loading/positioning/status/cleanup requests; unknown/oversized data produces an explicit capture_gap, no raw secret-bearing fallback. Do not include exception text or stack/environment/process arguments; only known reason codes and allowlisted error class names.
- Worker retains at most512 events, tx/rx max1024hex chars EACH. Evictions explicitly counted. `captureIncomplete` records omitted/rejected capture; main additionally detects sequence gaps and archive bounds. No mutation of already emitted events. No logging-induced protocol retry or changed parser/cleanup behavior.
- Main merge reconstructs a complete history if polling collected earlier events before ring eviction. Reject malformed/out-of-order/nonfinite/oversized DTOs. Persist async on the main process, not synchronously in the device owner. Private directory0700/files0600; fresh journal ID per attempt, independent of worker operation counter restarting at1. No renderer paths.

### Task1 — Python capture and root failure preservation (TDD)

Files: runtime/joy_loading_diagnostics.py(new); joy_loading_task.py; joy_measurement_experiment.py; joy_retained_loader.py; joy_alignment_session.py; related tests.

1. RED assertions reproduce failed-after-grip peer: snapshot must retain failed microstage/reason, exact last request and malformed/unexpected reply, then cleanup events. Unknown exception text containing secrets must never appear.
2. Capture exchanges **before** parsing, including timeouts/send errors and abort/disarm/close. Preserve first failure before cleanup so lastStage=closing cannot erase failedPhase. Pass loading-only observer through real retained composition, not separately mocked stages.
3. Keep capture bounded/in-memory and expose snapshot with deep copies. Repeated ready phase must not spam identical stage events. Existing profile bytes, packet order, timing limits, ownership and stream poisoning unchanged.
4. GREEN focused/full Python; contrast no-observer packet stream with observer packet stream; no job or standalone mat load.

### Task2 — Trusted diagnostics schema + main journal (parent, TDD)

Files: shell/native-joy-loading-diagnostics.ts(new validation/types), native-joy-loading-journal.ts(new storage), native-joy-service.ts, native-joy-ipc.ts, main.ts, preload.ts, tests.

1. RED: rejects forged malformed traces, unknown fields, bad hex/timestamps/counts; accepted data detached from input. Existing loading phase identity/authority gates retained.
2. Journal begin/preflight before physical start, then observe start/status/go/cancel snapshots; merge seq/detect gaps/finalize terminal state; no pressure/identity secrets. Recheck legacy/native ownership and session after async preflight and dialogs.
3. Persist uniquely per attempt, retain after failure/disconnect/restart. Mark logging/capture failures explicitly, never claim complete diagnostics when data dropped. No silently blocking device-owner I/O or causing automatic retry.
4. Host-only export API `exportLoadingDiagnostics?():Promise<{canceled:boolean}>`, channel native-joy:loading-diagnostics-export. Reject renderer fields, untrusted frame, active export that could block live cue; main save dialog chooses path. Export journal only, never arbitrary path/input; canceled dialog writes nothing.
5. GREEN schema/journal/service/IPC tests; path/permission/seq/restart/export tests.

### Task3 — Terminal failure/error UI + export (parallel, TDD)

Files: panels/NativeJoySetupPanel.tsx, native-joy-panel-controller.ts and tests.

1. RED failed inactive/retired state must remain visible as alert (not disappear on refreshing setup), with failure stage/reason and explicitly unverified physical stopping; no success/ejection claim.
2. Render diagnostic summary/completeness and safe hex details expandable; user-friendly message for missing diagnostics. Never render arbitrary exception text as HTML. Terminal canceled/completed distinguished honestly.
3. Export loading diagnostics… via optional `exportLoadingDiagnostics()` API, disabled while active; no path field. Clear export result messages; do not reset trace on disconnect/refresh.
4. GREEN controller + rendered terminal failure tests.

### Task4 — Integration/package/prepared test

Run root `npm run check`, compiled CJS/frozen no-I/O probes and profile-byte verifier to prove motion profile unchanged, plus diffcheck. Exercise real worker/SDK with explicitly inert scripted failure and validate/persist/export report; distinguish synthetic replies from real traffic. Verify actual packaged Electron terminal diagnostic UI using an explicitly labeled inert saved report/fixture, no fake hardware-success API. Build new ARM64.app and relocate/signature check. Freeze hashes, independent source/privacy/safety/code review and recheck. Prepare one new empty-housing12-inch-mat test packet with zero-gap capture/export acceptance; do NOT run it without fresh approval.
