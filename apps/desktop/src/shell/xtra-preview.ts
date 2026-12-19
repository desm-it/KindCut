// Inspection only. Never convert these defaults into a hardware job.
// Design Space 9.81.98 arm64: PBBridgeSelectedTools +0x40/+0x68;
// PBMachineMargins +0x10..0x28, use_this_info +0x30. See 0x100049480.
export const xtra = {
  machineType: 19,
  nominalWidth: 9.6,
  selector: { lower: 8.489999771118164, upper: 999 },
  xyDefaults: { cutIps: 4, travelIps: 4, cutAccelIps2: 13, travelAccelIps2: 38.599998474121094 },
  pressure: { tableType: 0, count: 16, calibrated: false },
  edgeOrder: ['top', 'bottom', 'left', 'right'],
  mat: {
    mode: 0,
    stockWidth: 8.5,
    maxWidth: 8.25,
    maxHeight: 11.75,
    margin: [1, 1, 0.5, 0.5],
    padding: [0.125, 0.125, 0.125, 0.125],
  },
  smart: {
    mode: 1,
    stockWidth: 9.5,
    minLength: 6,
    maxWidth: 8.5,
    maxHeight: 48,
    margin: [1, 0.44999998807907104, 0.5, 0.5],
    padding: [0, 0, 0.125, 0.125],
  },
} as const;
export function matchesSelector(selector: number) {
  return selector > xtra.selector.lower && selector < xtra.selector.upper;
}
// Check a single rectangular envelope, not machine coordinates, registration or grip.
export function checkSize(mode: 'mat' | 'smart', width: number, height: number, length: number) {
  if (
    ![width, height, ...(mode === 'smart' ? [length] : [])].every(
      (v) => Number.isFinite(v) && v > 0,
    )
  )
    return 'invalid';
  const limits = xtra[mode];
  if (width > limits.maxWidth || height > limits.maxHeight) return 'oversize';
  if (mode === 'smart' && (length < xtra.smart.minLength || height > length)) return 'stock';
  return 'fits';
}
