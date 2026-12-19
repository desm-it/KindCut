# Pass95 job owner / trusted-host interface

Implementation-only contract; no hardware trial is authorized. Existing load-only API and its meaning of Go=END remain unchanged. New job API has separate Go=execute after tool confirmation. Production entry remains an explicitly experimental pen trial; blade packets are compiled/tested offline but live blade admission remains blocked pending pen-first validation.

## Worker

`configuration` action `prepare_job` accepts exactly `id,op,action,plan,settings,pressureResponsesHex,pressureRequests`. Compile immutable source program. Return only:

```
{programDigest:string,tool:'pen'|'fine_point_blade',operation:'draw'|'cut',materialId:number,
 passCount:number,recordCount:number,pressureRequests:number[],heightInches:6.5|12,
 physicalCalibrationVerified:false}
```

`job` start accepts `id,op,action:'start',plan,settings,pressureResponsesHex,pressureRequests,programDigest,motionApproved:true,bladeRemovedConfirmed:true,timeout:30,jobTimeout:60`. Reject unexpected keys, invalid inputs/digest/session/firmware BEFORE first I/O; parent implementation will require tool pen for live job admission. Compile again; no arbitrary body/candidate acceptance. Hold actual existing RuntimeService operation lease in task thread from loading through cleanup. Use exact existing retained loader with housing removed and source profile unchanged. Start cannot replace any owner. Cancellable status and controls bypass operation lease only to signal/read this job owner.

`job` status accepts only `id,op,action:'status'`. `go` accepts `id,op,action:'go',operationId,toolConfirmed:true`; requires current waiting_for_go. `cancel` accepts `id,op,action:'cancel',operationId`. Go signals thread; no caller transport access. Closing signals/join, no concurrent cleanup sender.

State exact shape:

```
{operationId:number,phase:JobPhase,active:boolean,sessionRetired:boolean,jobStarted:boolean,
 programDigest:string|null,tool:'pen'|'fine_point_blade'|null,
 acceptedRecords:number,completedPasses:number,totalRecords:number,totalPasses:number,
 physicalCompletionVerified:false,motionStoppedVerified:false,
 diagnostics?:NativeJoyLoadingDiagnostics}
```

Phases: idle/loading_and_aligning/waiting_for_mat/gripped/measuring_y/positioning/waiting_for_go/setting_up/sending/draining/releasing/completed/cancelled/failed. `jobStarted` becomes conservatively true after Go admits executor (not a physical observation). Success is only protocol completion; never physical verification. Diagnostics use existing generic loading-diagnostic DTO structure but new safe labels setting_up/sending/draining and a program-bound allowlist for configs/data73. Same bounded512events; UnknownError mapping for custom exceptions. No authentication/keys/source files or arbitrary exception text captured.

## Trusted host and UI

Prepare request from renderer: `{profileId,calibrationId,source:NativeConfigurationSource}`. Trusted main loads selected exact profile+saved calibration and source-normalizes current SVG with existing compileNormalizedSvgForJoy; preserves exact material ID and ALL pressure passes. Retain source plan/settings/calibration/recipe in main only. Validate device fingerprint at start against connected native session. Use runtime offline prepare_job to validate; main returns a random opaque jobId plus safe metadata above. Never promote existing unsupported inspection API/results or accept bodyHex/approval booleans.

Start `{jobId}` requires genuine host load/empty-housing approval, current matched exact firmware/calibration device and no competing owner. Check profile/calibration identity/digest after async dialogs; stale preparation must fail. Source edits/profile selection need invalidate prepared handles; require current-source re-prepare after changes, no implicit stale candidate reuse. Start worker then poll job state until tool wait. Before Go, genuine host confirmation must explicitly require matching pen installed and clearance; renderer `toolConfirmed` is not authority. Bind approval to native session generation/current operation. NativeJoyService must reserve hardware while admission, operation, cancellation and process retirement occur; existing native loading/mat/offline/legacy paths cannot race it. No automatic connect/start or SliceBug fallback.

Live action gate: pen only, normal mat; blade/composite tools fail before I/O. Keep native general cut route blocked. Add explicit experimental native pen prepare/load/start/cancel/result controls with real errors/progress and no render-time effects. Built-in scripted peers and synthetic pressure tables exist only in test fixtures, never distributable or normal profile.

Persist safe job diagnostics in private trusted-main journal with storage preflight before dispatch and unique attempt ID; collect incremental snapshots through normal status polling so ring eviction is not silently called complete capture. Validate exact read-back and gaps; terminal status remains visible. Read-only restored history never resumes a lease. Observer/storage failure must not create extra device commands. Existing loading recorder/journal must not be weakened or fed fake jobStarted=false state.

Parent owns worker.py, joy_job_program.py, joy_job_task.py, joy_job_diagnostics.py and Python tests. Core child owns only joy_job_executor.py + its test. Host writer owns TypeScript/Electron/UI/tests and may extend NativeJoyService with appropriate job methods; do not modify Python, loading recipe or protected profiles.
