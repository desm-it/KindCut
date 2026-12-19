# Native Joy geometry planning (planning only)

KindCut now has a helper-free, local planning boundary. It does **not** enable
native drawing/cutting, send helper messages, or construct Joy device packets.
Native runtime cutting stays disabled. This API is not wired into Send or Load.

## Public APIs

- `@cricut-companion/craft-core`: `compileNativeJoyPlan(input)` accepts structured,
  normalized geometry and returns a `NativeJoyPlan`.
- `@cricut-companion/svg-preflight`: `compileNormalizedSvgForJoy(svg, options)`
  validates a strict SVG subset and calls the same pure planning core.

```ts
import { compileNormalizedSvgForJoy } from '@cricut-companion/svg-preflight';

const plan = compileNormalizedSvgForJoy(
  `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"
        viewBox="0 0 96 96" preserveAspectRatio="none">
    <path id="outline" fill="none" stroke="#112233"
          d="M 0 0 L 96 0 C 96 0 96 96 0 96 Z"/>
  </svg>`,
  {
    mat: { widthIn: 4.5, heightIn: 12 },
    materialId: 218,
    strokeTools: { '#112233': { tool: 'pen', operation: 'draw' } },
  },
);
// plan.execution === "unsupported". Data for planning, NOT authority to execute.
```

## Units and geometry

- Numeric SVG dimensions are CSS pixels at 96 pixels/inch. Output uses `pt72`
  (72 plan points/inch). A 96x96-pixel document produces a 1x1-inch material frame.
- ViewBox origin is subtracted before root scaling. Matrix stacks are composed
  root/ancestor/local, not concatenated through a permissive text parser.
- Absolute M/L/C/Z commands retain cubic controls. This stage does not flatten
  curves, sample a native trajectory, or apply a firmware coordinate codec.
- Calibration is `{ xPt, yPt }` in **plan points**, per tool, after transformation.
- Default `boundsPolicy: "clip"` clips transformed/calibrated stroked paths to the
  logical material rectangle. Lines use their true intersections; cubics are
  split using de Casteljau at boundary roots, not flattened or control-point-clamped.
  Bounds in this mode use curve extrema, not the control polygon. A retained cubic
  can therefore have controls outside the rectangle while its trajectory stays inside.
- Re-entry emits a new M. Discarded excursions are never bridged, and clipping a
  closed path does not invent a new cut edge along the material border. This is
  centerline clipping, not filled-polygon boolean intersection.
- `plan.clipping` reports the policy, changed path IDs and entirely omitted path
  IDs. A job with no remaining drawing geometry fails rather than running empty.
- Optional `boundsPolicy: "reject"` retains the earlier strict control-polygon
  bounds rejection. Invalid stock dimensions/oversized viewport versus selected
  mat remain configuration errors in either mode; clipping does not resize them.
- Boundary intersection calculations have a 1e-8 plan-point numerical snapping
  allowance, applied only to computed intersections/bounds, never wholesale to
  controls. Clipping rejects coordinates beyond +/-1,000,000 plan points instead
  of promising arbitrary-precision intersections. Both input and output have budgets.
- Logical mat limits are 4.5x12 inches for this original-Joy planning scope. These
  are not a verified firmware travel envelope or a substitute for future tool-tip,
  model/firmware, motion-state and device safety checks.

## Deliberately strict admission

The SVG facade accepts numeric/px width and height, an explicit numeric viewBox,
SVG namespace, g/path elements, one normalized matrix(...) per transform attribute,
explicit fill="none", six-digit hex strokes and explicit stroke-to-tool mappings.
Nonmatching viewport/viewBox aspect ratios require preserveAspectRatio="none";
other preserveAspectRatio modes are unimplemented.

Missing mappings, filled/unstroked paths, unsupported path commands, text, raster,
shapes awaiting normalization, styles, clipping, masks, filters, use/defs,
external/active content and malformed XML are rejected rather than silently skipped.
XML directives/entities/CDATA are not supported. This is not a general SVG
normalizer or sanitizer and does not replace a full future import-normalization
stage. Existing editor import and legacy SVG preflight behavior are unchanged.

Supported tool/operation pairs are pen/draw and fine_point_blade/cut. Default group
order is pen before blade, a KindCut policy—not an inferred firmware requirement.
Explicit tool ordering must list both supported tools once; path order is stable
within each group. Tool settings, pressures and protocol options are not invented.

Limits: 1,000 paths, 100,000 characters/path, 1,000,000 total path characters,
100,000 points, 64 ancestor/local matrices per path; the XML facade additionally
caps source length, markup count and traversal depth. Numeric attributes are limited
to64 characters/token and transform attributes to512 characters before regex matching.
No caller data is mutated.

## Offline candidate job data

`packages/joy-runtime/runtime/joy_offline_job.py` now accepts the JSON form of a
`NativeJoyPlan` through `compile_offline_job(plan, parser_selector=0,
options_word=0, batch_limit=56)`. This is an explicitly **offline-only** compiler:
M/L/C/Z steps become source-derived records, transferred points and candidate
inner-body hex. It preserves paths/tool groups and clipping metadata. Cubics are
not flattened in the admitted selector0 route. Fixed batch chunks are inspection
fixtures, not live adaptive sending. Begin/end body templates do not establish
an execution sequence.

The user-selected coordinate contract is now **KindCut-owned**, not a claim about
vendor-internal state. Current planner input uses schema2 and requires
`coordinateFrame: "kindcut_canvas_pt72_v1"`: logical canvas top-left, +X right,
+Y down, 72 points per inch. Existing normalized SVG transforms and declared
per-tool placement offsets are baked into that logical geometry before encoding.
They do not certify physical tool or paper alignment. The compiler rejects legacy
schema1 input, missing/foreign frame IDs and extra vendor-transform metadata;
regenerate old plans rather than silently interpreting their frame.

The existing f64/72→f32 candidate encoder remains unchanged. Candidate artifact
format version1 is distinct from source-plan version2; its metadata now names the
chosen frame and fixes physical origin/axes to `unverified`. Every artifact still
retains `execution: "unsupported"`, `safetyValidated: false` and
`configurationValidated: false`. No physical origin, pressure, readiness or stop
claim follows from this logical contract. No framing, crypto, tool setup,
loaded-ready check or worker/IPC/UI execution is added.

A real SVG→TS planner→isolated Python integration test lives in
`packages/svg-preflight/src/joy-offline-job.test.ts`. Its fixture contains a
closed cubic, a clipped line and two tool groups. Historical schema1 examples
below are research records, not valid current compiler inputs; regenerate them
through the schema2 planner before use:

- `research/cricut-native/workflow/examples/offline-pass49-plan.json`
- `research/cricut-native/workflow/examples/offline-pass49-candidate.json`

## What remains

- Full SVG normalization (relative/H/V/Q/S/T/A commands, shapes, fills, CSS etc.).
- Proven native cubic segmentation, Joy command selection and response contracts.
- Hardware-ready transforms, margin/tool-radius checks and job lifecycle policy.
- A reviewed native executor, trusted host authorization and deliberate UI wiring.

No new physical test or cutting was run to implement this boundary. Tests are
hardware-free. See the latest `research/cricut-native/HANDOFF.md` for verification
results and research status, not for implicit physical-operation permission.

## Explicit configuration and experimental app loading

`packages/joy-runtime/runtime/joy_tool_configuration.py` now exposes
`resolve_configuration(plan, configuration)` and
`compile_configured_candidate(plan, configuration)`. Configuration is a separate
schema1 argument, not an extra field silently added to the source-plan schema2.
The declared `kindcut_canvas_pt72_v1` frame remains required at the real compiler.

Supported scope is one pen/draw group, normal-mat precision context0. Require an
exact material-ID match, caller profile ID/unverified provenance, positive native
pressure request and all16 correlated calibration replies. Supply every XY and
ZA/ZB/theta speed/acceleration value plus all geometry flags/scalars/nodes;
omitted values are rejected, never filled with supposed safe defaults. XY names
retain shipped `ips`/`ips2` metadata; non-XY and geometry units remain unverified.
The fixture values in runtime tests are synthetic examples, not usable presets.

The result contains three real inspection-only `configurationBodyTemplates` and
an `effectiveConfiguration` summary. Source-exact projection uses position counts
in the machine word, F32 multiply100/FCVTAS speed rounding, and ordinary-profile
FCVTPS dimensions. These templates are **not sent**; execution stays unsupported
and configuration/safety/physical readiness are not certified. Blade remains
blocked. See `workflow/config-loading-pass81.md` under the research directory for
source evidence, local admission policy and remaining limitations.

The app separately exposes **Align loaded mat…**, **Finish alignment check** and
Cancel in Native Joy setup. This uses the existing fixed tool-removed experiment,
not ordinary material presets. Fresh host confirmation and exclusive worker
ownership are required. Finish ends the check and retires the session; it starts
no job. ACKs/software phases do not prove loading, alignment or physical stopping.
No discovery, connection or movement is initiated by mounting the panel.
