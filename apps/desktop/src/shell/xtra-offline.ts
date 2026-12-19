// Pure, offline-only observations. No device API, no actuator counts, no motion output.
import { checkSize, xtra } from './xtra-preview';
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const word = (v: unknown): v is number => positive(v) && Number.isInteger(v) && v <= 65535;
export type Recipe = {
  id: number;
  tool: 'dragKnife' | 'feltPen';
  mode: 'precisionMode' | 'matlessMode';
  pressures: number[];
};
// Import explicit per-pass requests only. Ambiguous keys have no winner.
export function readRecipes(data: unknown): Recipe[] {
  const found = new Map<string, Recipe | null>();
  for (const group of ['customMaterials', 'dialSettings'])
    for (const item of list(obj(obj(data)[group]).materials)) {
      const row = obj(item),
        id = row.globalId;
      if (!positive(id) || !Number.isSafeInteger(id) || row.isCustom === true) continue;
      for (const machine of list(row.machineMaterials)) {
        if (obj(machine).machineTypeId !== 19) continue;
        for (const t of list(obj(machine).tools)) {
          const tool = obj(t).name;
          if (tool !== 'dragKnife' && tool !== 'feltPen') continue;
          for (const mode of ['precisionMode', 'matlessMode'] as const) {
            const source = obj(t)[mode];
            if (source == null) continue;
            const key = `${id}/${tool}/${mode}`;
            if (found.has(key)) {
              found.set(key, null);
              continue;
            }
            found.set(key, null);
            const m = obj(source),
              count = m.multiPass;
            if (
              !word(count) ||
              count > 64 ||
              (m.multiPressure != null && !Array.isArray(m.multiPressure))
            )
              continue;
            const multi = list(m.multiPressure);
            const values = count === 1 && !multi.length ? [m.pressure] : multi;
            if (values.length !== count || !values.every(word)) continue;
            if (count === 1 && m.pressure != null && m.pressure !== values[0]) continue;
            found.set(key, { id, tool, mode, pressures: [...values] });
          }
        }
      }
    }
  return [...found.values()].filter((r): r is Recipe => r !== null);
}
// 0x100047a04, normal initial loading. These are not material cutting speeds.
export function loadingPair(speed?: number, acceleration?: number) {
  return positive(speed) && positive(acceleration) ? [speed, acceleration] : [3, 10];
}
// Single visible rectangle only. Real family metadata and rounding can override this estimate.
export function estimatedLength(bottom: number) {
  const { margin, padding, minLength } = xtra.smart;
  return Math.max(minLength, bottom + margin[0] + margin[1] + padding[0] + padding[1]);
}
type Trial = {
  mode: 'mat' | 'smart';
  width: number;
  height: number;
  length: number;
  x: number;
  y: number;
  gripped: boolean;
  measured: number;
  cancelled: boolean;
  unloaded?: boolean;
};
export function simulate(t: Trial) {
  const result = (
    stage:
      | 'unloaded'
      | 'stock'
      | 'cancelled'
      | 'dimensions'
      | 'placement'
      | 'grip'
      | 'measurement'
      | 'preview',
  ) => ({ stage, hardwareReady: false as const });
  if (t.cancelled) return result('cancelled');
  if (t.unloaded) return result('unloaded');
  if (checkSize(t.mode, t.width, t.height, t.length) !== 'fits') return result('dimensions');
  const limits = xtra[t.mode];
  const bottom = t.y + t.height;
  if (
    ![t.x, t.y].every((n) => Number.isFinite(n) && n >= 0) ||
    t.x + t.width > limits.maxWidth ||
    bottom > limits.maxHeight ||
    (t.mode === 'smart' && bottom > t.length)
  )
    return result('placement');
  if (t.mode === 'smart' && t.length < estimatedLength(bottom)) return result('stock');
  if (!t.gripped) return result('grip');
  // Deliberately conservative preview rule, not a sensor tolerance or firmware limit.
  if (!positive(t.measured) || t.measured < (t.mode === 'mat' ? 12 : estimatedLength(bottom)))
    return result('measurement');
  return result('preview');
}
