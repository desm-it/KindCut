# Main Native Make workflow implementation plan — pass102

> **For Hermes:** Execute bounded renderer slice with TDD and an independent read-only review. Preserve dirty work; no staging, commits or resets.

**Goal:** Start moving existing native pen/restricted-cut controls into the main workspace Make flow, not Settings, without widening hardware authority.

**Architecture:** Reuse the existing single NativeJoySetupPanel/controller tree and actual current-workspace source. Open from primary Make/Start and Settings navigation. Keep one controller tree mounted after first opening so closing the sheet neither loses the prepared source nor ends/cancels/disconnects a retained session. Explicit SliceBug remains its existing separately confirmed route. No dual ownership or automatic fallback.

**Tech Stack:** React/TypeScript, Vitest, existing Electron IPC and Python Joy worker unchanged.

## Evidence and live-session boundary

First physical blade trial user-observed successful. Archived a00453fb-5034-400f-b759-69c788407ae5:111/111records,3/3passes,retained_ready/active,598contiguousdurableevents, no abort/disarm. Operator reports no post-action home. Do not connect/poll radio/move/unload/close/restart the real pass100 app or mat. Build a different release directory and inspect only a separate offline GUI/profile. No physical trial authority is implied by this coding request.

## Task1 — Main Make sheet (renderer only)

Create `apps/desktop/src/components/modals/NativeMakeModal.tsx` and test. RED: accessible labelled dialog, sequentialdesign/load/tool/finish guidance, emptyclampblade/loading rule, retainedmat close semantics, unsupported combined/home limits truthful. GREEN: reuse NativeJoySetupPanel + exact material/source/config APIs, no new RPC or approval flags. Modal hide must preserve children after first mount, including source invalidation and busy ownership.

Run `npm test --workspace=@cricut-companion/desktop -- src/components/modals/NativeMakeModal.test.tsx`.

## Task2 — Move entry points, not authority

Modify `App.tsx` primary onStartCut/handleOpenCutPreview to choose nativeMake before SliceBug planning when explicitlynative or eligiblemacOSAuto. Add a tested pure route helper if needed. Unknownstartup failsclosed (not legacy fallback); explicitSliceBug unchanged. Thread existing getNativeConfigurationSource and workspace material callback. No allpaths→singletool filtering, broadblade support, privateflags or duplicatedcontroller tree.

Modify `SettingsModal.tsx` + tests: retain backend/AIpreferences and OpenMake navigation, remove physical NativeJoySetupPanel. Settings OpenMake closesSettings and opensMake. Render only one panel tree.

RED/GREEN routingtests and integrationAST/renderer tests must prove branch precedes legacy createPlan, one controller mount, close doesnotresetpreview/session, emptyAPI no automaticjob. Run focusedtests and desktoptypecheck.

## Task3 — Regression, artifact and independent acceptance

Run `npm run check && git diff --check`; inert SDK/main replay still passes. Build ARM64 to a NEW `release/native-main-make-pass102` directory (never overwrite live pass100). Verify strictsignature and frozen-module identities. Launch onlyisolatedcopiednonsecretconfiguration/profile withupdatesdisabled, no discovery/Connect. Real primaryMake opensnativeUI (no SliceBugplanning), settingshasnavigationnotphysicalcontrols, hide/reopenretainsUI, private20mmsquarepreviewstill111records/3passes. No fake native-ready API or auto physical confirmations. Freeze sourcehashes and independently review touchedrendererbindings/defaultdeny/source/lifetime. Parent verifies all readbacks before acceptance.

## Later separately reviewed tasks — not silently enabled by UI work

1. Job queue groups each pen/cut explicitly, no skipped/redrawn paths; preserve source digest/material/calibration/epoch and one retained owner.
2. Supported same-mat pen→blade transition: currentrestrictedblade requiresfreshsession and forbidscutnext, so cannot bypass fromrenderer. Requires reviewed runtimepolicy, lifted/stoppedtoolchangewait, freshbladeGo, exact queue accounting and cancel/materialloss/fault/recovery tests.
3. Post-tool lifted return tojob0,0, not abort/disarm/unload or assumedfirmwarehoming. Verify frame, reachable origin, knownnoncontactrecords/lift/drain, pertoolnotperpressurepass semantics, boundedfaults. Source-backed feasibility report first; controlledphysicalmotion needs new approval. No rawopcodeguesses.
4. Full end-to-end mainUI physical sequence: create design→load once→pen→park/toolchange→cutallpasses→park→explicitunload. Requires capabilities2+3 and freshsupervision; firstUIincrementdoesnotclaimthis worksalready.
