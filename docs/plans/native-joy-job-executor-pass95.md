# Native Joy job executor implementation plan

> **For Hermes:** Execute task-by-task with TDD and independent final review. No commits or hardware execution are authorized by this plan.

**Goal:** Implement the standalone original-Joy job execution path and validate it offline, preserving the successful loading sequence and requiring a separately approved pen trial before a blade trial.

**Architecture:** Compile exact workspace/material/settings/calibration inputs into an immutable host-owned program; never promote renderer-supplied inspection bodies into machine authority. A single worker lease must span retained loading, actual host Go, tool configuration, begin/data/flow-control/drain/end and guarded cleanup. Trusted main owns approvals, stale-session/candidate invalidation and cross-backend exclusivity. Experimental wire completion remains distinct from physical completion.

**Tech stack:** Existing Python runtime/framed encrypted channel, TypeScript/Electron main+preload, React, unittest/Vitest, PyInstaller and Electron packaging.

## Constraints

- Software-only: no discovery, connection, reset, status reads on hardware, vendor/helper execution or motion/cut commands. All peers synthetic and explicitly labeled. Preserve all existing dirty/untracked files; no staging/commits.
- Reuse pass94 loading profile and pass93 reply repair without changing its recipe. Preserve16 calibration rows, exact material identity, every recipe pass/pressure, separate pen/blade configuration and KindCut's declared logical frame. Do not claim that frame calibrates physical origin.
- Existing unsupported offline-candidate APIs remain inspection-only; create a separate executable-program admission path, not a renamed safety flag. No raw packet/body IPC from renderer.
- Bind lifecycle decisions to existing source evidence or a targeted new static observation. No guessed ACK terminators, busy flags, delays, velocity, coordinate calibration or completion semantics. Missing required source binding is a real blocker, not permission to simulate success.

## Task1: Immutable program compiler (parent; TDD)

Create `packages/joy-runtime/runtime/joy_job_program.py` and `tests/test_joy_job_program.py`.

1. Add only throwing API seam `compile_job_program(plan, settings, pressure_responses, pressure_requests)` and behavior tests using existing synthetic configuration/plan fixtures.
2. Run package unittest discovery on that file: intended compilation assertions must fail, not import/collection errors.
3. Compile every explicitly supplied pressure through existing `compile_profile`; validate all inputs before any execution path. Preserve per-path record boundaries and all records independently of fixed offline chunk sizes. Freeze nested values and compute a stable program digest.
4. Test material/tool/recipe mismatch, invalid and bool pressures, bad calibration, caller mutation after admission, unsupported candidate/body injection, multiple passes and blade/pen source distinction. Rerun neighboring compile tests.

## Task2: Native lifecycle contract (read-only research child)

Write `workflow/job-executor-contract-pass95.md`, reusing source-bound draw ACK/feedback, selected status, normal tool configuration and initial-Go evidence. Identify exact begin/data/positive feedback/negative handling/queue drain/end/cleanup consumers and required setup ordering. Resolve concrete gaps before production executor writes.

## Task3: Single-owner bounded executor (parent or explicitly scoped writer; TDD)

Create `runtime/joy_job_executor.py`, `tests/test_joy_job_executor.py` after task2 resolves required facts. Use the actual framed channel and existing borrower stream-health guard, not a raw-send API. Dynamically slice records against source-bound feedback; require a successful correlated response before advancing. Negative responses fail without automatic replay. Bound time, cancellation, material loss, status polling and telemetry. Distinguish late consumed valid replies from uncertain/malformed I/O; invalidate all cleanup branches on uncertainty. Preserve every pass/configuration and emit progress without claiming physical completion. Test full literal wire order, adaptive slicing, no lost/duplicated records, bad/negative replies, cancellation at each phase, deadlines, presence loss, observer exceptions and cleanup failure.

## Task4: Worker composition and authority (TDD)

Extend `worker.py` with an asynchronous job owner, keeping loading-only behavior unchanged. Tests must exercise actual RuntimeService loading→Go→executor→cleanup with an inert peer, not replace each stage with successful mocks. Denied requests cannot send/spawn/read secrets; public status/mat/disconnect cannot reenter or race ownership. Validate exact firmware and bound borrower identity. Signal-only status/cancel requests must remain responsive; service shutdown joins bounded cleanup without a second sender.

## Task5: Trusted main, IPC and usable app integration (TDD)

Use existing configuration store/service and source builder; retain immutable candidate/source/profile/calibration bindings in main and invalidate changes during awaits. Add explicit experimental job types/service/IPC rather than accepting renderer approval flags or raw bodies. Test trusted sender, denied genuine-host confirmation, changed session/material/profile/calibration, repeated/double starts, cancellation and legacy mutual exclusion. Add visible progress, error, cancel and completion state; host Go must distinguish starting a job from ending loading-only checks. Keep no automatic connection/job at startup and no SliceBug fallback. Do not silently enable a blade test while a pen-first physical gate is still pending.

## Task6: Verify actual artifact and review

Run root `npm run check`, frozen configuration/boundary probes, `git diff --check`, real inert SDK→compiled-main flow and negative paths. Freeze exact source/proof hashes; independently review complete untracked files and source bindings. Build ARM64 app, verify ad-hoc signature, relative/contained framework links and relocated frozen runtime. Exercise actual isolated Electron renderer/preload/main with hardware/secret tripwires, not fake successful APIs. Preserve real user calibration and pass94 baseline. Report code/unit/integration/package and physical validation separately. Request one new supervised pen test only when all offline gates pass; do not run it as part of implementation.

## Completion checklist

- [x] Required native lifecycle source bindings resolved
- [x] Immutable source-bound program compiler, RED→GREEN
- [x] Adaptive sender, drain/finish/cancel/error paths, RED→GREEN
- [x] Worker lease and retained-loader composition exercised
- [x] Trusted host approval and stale-input protection exercised
- [x] Application integration usable and no automatic startup work
- [x] Full tests/build and relocated package validation
- [x] Independent source/code review and exact hashes accepted
- [ ] Physical pen trial separately authorized (NOT part of this task)
