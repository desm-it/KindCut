# Recovered Joy catalog → app integration and actual Electron/package verification (pass84)

## Scope and constraints
Integrate reviewed pass83 defaults and real cached material recipes. No hardware, Bluetooth, discovery, connection, calibration read, mat operation, drawing or cutting. UI/package checks must use isolated KindCut userData/sessionData and disabled updates. No vendor helper execution. Preserve all dirty work and do not commit.

## Acceptance
- App-owned standalone catalog173tool profiles/96materials; source pressure + effective model12 defaults, no runtime vendor cache/app dependency.
- Exact native material ID matching, not fuzzy names or arbitrary remapping. Explicit source-preset selection/confirmation. Persist source identity and multi-pass recipe.
- Compile every pass with its source pressure and preserve count/order/all configuration bodies. No scalar pressure edit silently reducing multi-pass. No execution API enabled.
- All96native material choices available in Settings, changing actual workspace selectedMaterialId; forward workspace identity through Settings/Setup to configuration panel.
- Real current workspace→compiler tests for source-catalog single/2/3pass recipes; persistence/import/export and mismatch/negative tests. Synthetic calibration only for explicitly labeled offline tests.
- Full root check/build/frozen-worker verification and independent source review of changed scope.
- Actual built Electron renderer/preload/main IPC and macOS .app package launch on isolated profile. Verify catalog count, mismatch gate, explicit adopt/persist/restart, multi-pass display/compile where feasible, unverified flags, and no discovery/connection or vendor helper on startup. Capture screenshots/evidence; metadata-only probes never establish device safety.

## Ownership
Backend child deleg_b4714a8f task0: shellcatalog/store/service/types/IPC/preload andtests. UIchildtask1: configurationPanel/controller/tests only. Parent: App/SettingsModal/Setup/DesignWorkspacelabels, startup metadata routing, userDataisolation, integration and real UI/package checks. Wait for callbacks; don't poll children.

## Parent implementation checkpoint
- Added exact-ID-deduped native material metadata helper; RED/GREEN5tests.
- App local catalog metadata read on mount (no worker/device); Settings exact workspace material dropdown96options; passes material identity to Setup→configuration panel. DesignWorkspace uses actual source name if present.
- Found App startup unconditionally requested legacy SliceBug status. Added readCutterStartupSnapshot routing: native/autoMac uses native metadata only; native errors never trigger legacy fallback. RED/GREEN4tests. Explicit legacy preference retained.
- Added KINDCUT_USER_DATA_DIR launch-only override isolating both Electron userData and sessionData; normal launch unchanged. RED/GREEN3tests. Actual verification profile must use this and KINDCUT_DISABLE_AUTO_UPDATE=1.
- Backend/UI contract strict: configurationAdopt({catalogId,materialId,materialName,confirmed:true}); backend REQUIRES materialId===catalog.sourceMaterialId. Catalog.materials optionaltypebackcompat/servicealwayspopulated. Profile.recipe stores catalogId/sourceMaterialId/workspaceMaterialName/passCount/pressureRequests. CompileResult.passes includes every pass/candidate; candidate.passPlan displays count/pressures/executionunsupported. Multi-pass scalar update rejected.


## Verified implementation and actual package checkpoint

- Parent repaired backend tests' old invalid partial settings fixture rather than weakening library validation. Actual2/3pass compile tests pass; multi-pass scalar override rejected before worker I/O; singlepass override updates both scalar and recipe.
- Stale adoption target now checked against CURRENT workspace id/name; prepare button rejects saved-profile/workspace mismatch before IPC. Full preset names/tool/pass counts visible; per-pass JSON is individually expandable.
- Catalog golden tests verify EVERY one of173settings against reviewed pass83data and raw actualmultiPressure, preserving96IDs,15two-pass and2three-pass recipes.
- Real development Electron UI:173preset choices/96materials, mismatchdisabled, explicitheavyCardstock211adopt/selection, actualworkspaceSquare, actual3offlineworkerpasses, zero forbidden/secret-read attempts.
- First package attempt failed codesign because Nodefs.cp rewrote framework-relative links to absolute build-tree links. Added copyRuntimeResources(verbatimSymlinks:true) plus relocation regression. No vendor helper executed.
- Rebuilt macOSARM64.app successfully. codesign --verify --deep --strict passes (localad-hoc, NOTnotarized). All4native-runtime symlinks are relative and remain insidepackage.
- Copied .app away from build directory and launched ACTUALpackagedapp fromrelocatedpath: app.isPackaged=true, userData/sessionDataexactlyisolated. Actualtrustedpreload→mainIPC→frozenworker compiled1/2/3pass recipes withall3bodiesperpass, geometryflag02, executionunsupported and safety/configurationfalse. Explicitlysyntheticcalibrationonly, notbundled. ClosedandreopenedSAMEpackage/profile; all3savedrecipes+selectionpersisted. No productionuserdata touched.
- Final rootcheck827tests/typechecks/builds+compiled/frozen10configuration-onlyrequests+diffcheckPASS. Source29files independently reviewed bydeleg_b5781983:41targetedtests/desktoptypecheck/compiled-frozenprobe/diffcheckPASS; no blockers. Final29hashrecheck matched.
- Package: apps/desktop/release/native-catalog-pass84/mac-arm64/KindCut.app. Screenshot/evidence: workflow/evidence/catalog-app-pass84/{actual-packaged-ui-check.json,package-cold-restart-check.json,packaged-three-pass-inspection.png,final-root-check.log}.
- Owned development/packaged verification apps exited, no hardware action. Independent review accepted, finalsourcehashes matched, app signature rechecked, debugportsclosed, IRLpacket finalized. No physical test or cutting authorization.

## Remaining
All software acceptance criteria completed. Additional actual compiled-service→frozen-worker export/import test preserved1/2/3pass recipes and rejected a truncated recipe before worker I/O. The first supplemental invocation used the wrong test-profile path from the kernel environment; rerun with explicit balanced scratch TMPDIR/source path passed. No production code changes were needed. Independent review record: workflow/evidence/catalog-app-pass84/independent-review.json. Preparation-only test packet: workflow/irl-test-pass84.md. Physical device behavior, actual calibration, loading/alignment and cutting remain unverified; obtain fresh explicit approval before any device stage. No commit or install to /Applications.
