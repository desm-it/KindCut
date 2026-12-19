import { it, expect } from 'vitest';
import { readRecipes, simulate, loadingPair, estimatedLength } from './xtra-offline';
const sample = (id = 19, passes = [100, 110]) => ({
  customMaterials: {
    materials: [
      {
        globalId: 3,
        materialName: 'Synthetic',
        machineMaterials: [
          {
            machineTypeId: id,
            tools: [
              {
                name: 'dragKnife',
                precisionMode: { multiPass: 2, pressure: 100, multiPressure: passes },
              },
            ],
          },
        ],
      },
    ],
  },
});
it('admits only typed Xtra rows, never invents missing passes', () => {
  expect(readRecipes(sample())).toEqual([
    { id: 3, tool: 'dragKnife', mode: 'precisionMode', pressures: [100, 110] },
  ]);
  for (const data of [
    sample(12),
    sample(19, [100]),
    sample(19, []),
    sample(19, [0, 1]),
    sample(19, [1, Infinity]),
    null,
  ])
    expect(readRecipes(data)).toEqual([]);
});
it('keeps duplicates out of the report', () => {
  const d = sample();
  d.customMaterials.materials.push(...d.customMaterials.materials);
  expect(readRecipes(d)).toEqual([]);
});
it('selects both loading overrides together or neither', () => {
  expect(loadingPair(5, 0)).toEqual([3, 10]);
  expect(loadingPair(5, 6)).toEqual([5, 6]);
});
it('accounts for default matless margin without claiming a measured origin', () => {
  expect(estimatedLength(2)).toBe(6);
  expect(estimatedLength(10)).toBeCloseTo(11.45);
  const t = { ...base, mode: 'smart' as const, x: 0, y: 0, height: 10, length: 11 };
  expect(simulate(t).stage).toBe('stock');
  expect(simulate({ ...t, length: 12, measured: 11 }).stage).toBe('measurement');
  expect(simulate({ ...t, length: 12, measured: 12 }).stage).toBe('preview');
});
const base = {
  mode: 'mat' as const,
  width: 8,
  height: 11,
  length: 12,
  x: 0.25,
  y: 0.75,
  gripped: true,
  measured: 12,
  cancelled: false,
};
it('uses cut-area offsets not nominal width or sensor position', () => {
  expect(simulate(base)).toMatchObject({ stage: 'preview', hardwareReady: false });
  for (const x of [-1, 0.251, NaN]) expect(simulate({ ...base, x }).stage).toBe('placement');
  expect(simulate({ ...base, y: 0.751 }).stage).toBe('placement');
  expect(simulate({ ...base, mode: 'smart', length: 12, y: 2 }).stage).toBe('placement');
});
it('never advances with missing grip, bad measurement or cancellation', () => {
  expect(simulate({ ...base, gripped: false }).stage).toBe('grip');
  for (const measured of [0, 11, NaN, Infinity, -1])
    expect(simulate({ ...base, measured }).stage).toBe('measurement');
  expect(simulate({ ...base, cancelled: true }).stage).toBe('cancelled');
});
