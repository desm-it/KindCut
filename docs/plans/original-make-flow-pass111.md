# Pass111 — restore the actual original Start Cutting interaction

**Status: implemented and verified as a local UI release candidate.** Root checks: 1,210 tests passed; compiled SDK regressions and actual three-action colour queue passed; host/UI code reviews passed with current source hashes. Actual relocated ARM64 packaged window verified full/selected filled previews, five visible icon steps, controller/prepared identity, and default-hidden advanced information. Screenshots and receipts are in `docs/research/cricut-native/workflow/evidence/original-make-flow-pass111/`.

Limits: the independent screenshot reviewer could not inspect pixels, so no independent visual approval is claimed. The isolated debug copy required forced termination after graceful quit stalled; normal shutdown is unverified. No physical cutter validation, notarization, publishing, installation over the user app, or real-session replacement was performed.

Artifact: `apps/desktop/release/original-make-flow-pass111/mac-arm64/KindCut.app`.


Latest user correction supersedes pass110 layout: load icon → a pen icon for EACH colour → blade → unload, clickable tool previews and a clearly accessible full-design view with cut shapes filled in the configured behind colour. Reference is the real `CutPreviewModal.tsx` icon timeline/current-step detail and original `buildWorkspaceCutPreviewSvg`, not numbered generic stages.

Preserve pass110 advanced-info setting and deliberate single-action host authorization, pass109 per-object blade passes, all loading/binding/Go/End guards. No physical session/app operation during coding.

1. Shared pure action partition: stable one group per pen colour, then blade; max32/no omission; tests RED→GREEN. Workflow action colour optional closed-schema hex6; preserve old metadata compatibility.
2. Host freezes/compiles every colour and blade before first load; pen-only queues supported. One load, fresh operation and Go for each pen colour then blade. Test actual inert worker exact concatenated data/origin returns and stale-Go rejection; no Python production changes needed.
3. App execution-source/visual-source separation: original workspace cut preview builder supplies preview-only visualSvg, paperColor and behindColor. Strict execution source has no visual fields. Colours/paper preview must not become motion authority.
4. Original visual flow: shared mat/tool glyphs, one icon per pen colour, cut and unload. Actual phase/current tool separate from manually selected preview. Full-design default/eye control, original filled/clip/fill-rule preserved. Preview-only clicks never execute or change tool admission.
5. Test integration, actual isolated Electron multi-colour/full preview/advanced toggle/controller continuity, root/SDK/frozen bundle, independent review. Build a separate original-make-flow-pass111 artifact, no automatic user-app switch or publish.
