# Seamless Make — pass112

Latest Joel request: no subtitle; editor material choices only (218 light,19 medium,211 heavy,20 vinyl); Plan; aligned/larger step glyphs and labels. No separate Find/Connect/device selector for one candidate or Prepare step. Opening Make is explicit discovery/connection intent, not permission to load/move. Reuse connected owner, prepare automatically, one contextual footer action beside Close: connect/retry when necessary, load, each coloured pen Start, cutting Start, unload. No generic keep-hands-clear tagline. Preserve specific clamp/tool-install/stopped-motion requirements and Cancel/errors.

Implementation ownership: host child provides scoped connectForMake and motion-free frozen armNext; recipe child provides atomic exact-source ensureMakeSelection; presentation child provides compact picker/footer container/alignment. Parent owns setup/job controllers and owner orchestration/portal, then wires automatic host preparation AFTER child providers are verified.

Acceptance: source/unit tests for single-attempt/no-auto-motion, footer transitions, exact recipes; compiled host+real inert SDK complete pipeline; actual isolated app preview/4 materials/footer/automatic transitions; full checks/package/source hashes. Never use live hardware for automation verification or replace the user's current app/session.

## Completed local candidate

- Latest graphical material steering implemented using shared editor glyphs: paper/cardstock Light/Medium/Heavy (218/19/211); current supported on-mat vinyl (20). No catalog dropdown or implied Smart Vinyl support.
- Deliberate Make entry discovers/connects once or reuses the existing app owner; plan preparation and motion-free frozen next-tool arming are automatic. Loading, every tool Go and unloading remain explicit trusted footer actions.
- No header subtitle, Find/Connect/Prepare body controls, generic Keep-hands-clear text, or duplicate body Load. Plan icons/labels are aligned; contextual primary action is beside Close. A device picker is shown only for multiple candidates.
- Actual packaged renderer/preload/main plus production SDK with an explicitly inert peer completed the whole footer workflow and reopen/multiple-candidate cases. All four exact materials prepared through actual IPC; final paper/vinyl graphical modes and visible layout bounds verified. Independent pixel inspection is not claimed.
- Full root checks: **1,243 tests passed**. Signed package matches **72 current built files**, excludes test fixtures, and has four valid relative runtime framework links. Final source manifest covers 26 scoped files. No source reset, staging, commit, notarization, publishing or replacement of the user's app.
- Original missing-selector review finding was retracted. Final historical-completion/footer fix and graphical deltas have regression and actual packaged-UI verification; reviewed-source deltas are documented honestly rather than claiming old peer hashes approve new graphics.

Artifact: `apps/desktop/release/seamless-make-pass112/mac-arm64/KindCut.app`.
Evidence: `docs/research/cricut-native/workflow/evidence/seamless-make-pass112/`.
Screenshots: `seamless-graphical-paper.png`, `seamless-graphical-vinyl.png` (already sent).

Limits: synthetic/inert transport validation, not physical Bluetooth, cutting or stock-suitability certification. No unsupported matless/Smart Vinyl mode. General graceful quit remains outside this acceptance; isolated test copies exited via `app.exit(0)`, their debug ports were confirmed closed, and the user's existing app/session was not replaced.
