# Restricted first-cut trial Implementation Plan

> For Hermes: implement named independent seams with TDD and exact-hash review. No commits or live hardware changes.

**Goal:** One explicitly approved 20mm axis-aligned square cut on source material211, normal12inmat, saved matching real calibration, exact existing fine-point-blade precision recipe223/223/223. Not generic blade admission.

**Architecture:** Fresh-session loading with NO BLADE/empty clamp, then separate genuine blade-installed Go. Strict shared JSON policy and equivalent TS/Python geometry/settings admission, metadata-only compilation, private opaque source handle, queued source revalidation. Existing executor/bodies/speeds/drain/cleanup unchanged. Normal successful cut retains mat; only explicit End releases normally. NO blade next-action, pause, resume, or automatic parking. Pen behavior unchanged.

**Tech:** Python runtime+unittest; TS trusted host+Vitest; React actual UI; existing SDK/inert/frozen ARM64 pipeline.

## Exact contract

- Canonical identical policy copies runtime/profiles/first-cut-trial.json and shell/joy-blade-trial-policy.json; parity test required. Policyid joy-20mm-square-v1. All selected settings except benign profileId EXACT semantic match; full recipe[223,223,223]; material211/4.5x12/framekindcut_canvas_pt72_v1. No new pressure/speed defaults.
- `requireBladeTrial(plan,settings,pressures)` / `require_blade_trial(...)` validate single fine_point_blade/cut group, exactly one closed axis-aligned20mm square, no cubics/extra paths/subpaths, four distinct corners, at least10mm edge margin against mat and material, no clipped/omitted paths. pt72 units; 20mm*72/25.4; tolerance1e-6pt. Accept M+3L+Z, explicit closingL(+Z), CW/CCW/startcorner variants. Reject absent/extra/malformed/nonfinite/bool inputs. Existing full compiler validation still applies.
- Fresh worker `start` adds `bladeTrial:'joy-20mm-square-v1'` ONLY for validatedblade; pen markers forbidden. Existing motionApproved/bladeRemovedConfirmed strictTrue retained. Source mayprepare offline, but load needsactualgenuinehostconfirmationdefaultDeny. All validators execute before first I/O/lease acquisition.
- Blade `go` also requires strict `bladeInstalledConfirmed:true` plus existingtoolConfirmedtrue/opid; only trusted actor produces it after genuine tool-specificMainconfirmation+sourcequeuedchecks. Pen markerforbidden. Rendering/IPC cannot supply approval/rawbody.
- Blade `_next` and any next afterblade deny0I/O; cut pause/resume disabled/rejected atalllayers. Cancel/End work and preserve possiblecleanupmovement. Timeout60s unchanged, no automaticretry orpark.

## Task1 runtime (delegate)
Own newruntimejoy_blade_trial.py, jobtask.py, test_worker_job_api.py and newtest_joy_blade_trial.py. Existingpolicyreadonly. Minimalthrowinghelperseam→behaviorRED→policy+squarevalidator→boundaryRED→workerstart/go/denyNextPauseResume. Actual3-passloader→Go→sender→retained→End test; deniedtokens/toolGo/mutations/bindings0I/O. Never editexecutor/loaders/opcodes/settings. Run realunittest discover.

## Task2 host actor (delegate)
Own newshelljoy-blade-trial.ts, newtest, native-joy-service.ts+actor.test.ts. Policyreadonly. TDD strictpredicate/sourceparity; conditionalstartallowlist+privatebindingtool; initialmetadataexpectedtool dynamic; goaddsbladeInstalledConfirmedonlyvalidatedprivatecut binding; next/pause/resume fromblade deny. No changesIPC.Main/Bserviceparentowned. Testordinarypenunchangedandwrongcap/shape0RPC.

## Task3 trustedservice/Main/controller/view(parent)
TDD reject invalidcutprepare; validatedcutfreshonly; exactimmutablepolicyvalidation bothprepare/start, snapshot+genuine load/toolapproval+queuedrechecks. Pass markerONLYcut. Require state.tool==preparedtool. Bladegoallowedfreshawaittool; rejectpause/resume/crossnext. Main genuine loadingemptyclamp/noblade and bladeGo prompts, defaultCancel/sourceblocker checks. UI exact20mm/samepreset/all3passes, bladeinstallationAFTERalignment andobservedstop, cut-specificGo/counter/error, no cutpause/next. Controller recognizessavedfinepointbladebuttrustprivatevalidation. Existingno-argsIPC staysclosed.

## Task4 actual pipeline/artifact
Extend actualSDK+compiledMaininertpeer three-passsquarecase, separatefalseGo/noearlycut/oneLoad/noautomaticrelease/End. Newinvalidshape/admission fixtures. Rootcheck+diff. Frozen source+policyparity actualbytecode guardchecks; signedARM64 package, isolatedrelocatedactualGUI/sourcecompilerpreview for square+recipe, no realcalibrationbundled. Physicalapp98retainedowner must NOT be closed/restarted/reprobed or endpointcalled. No live actions duringsoftwarework.

## Task5 review/handoff
Independent exacthashruntime+host reviews finalscope, resolveconcreteblockersbounded. Archivecounts/artifact/limitations and preparetestSVG20mmsquare. ReadytoREQUESTfreshsetupandGo only, not physicalcut success. Existingphysicalmat mustEndseparatelywithuserapproval beforeusingnewrealapp; firstcut loadingNO BLADE then installafterready—not silentlyloadingwithblade. No vendorhelpers or generalbladeunlock.
