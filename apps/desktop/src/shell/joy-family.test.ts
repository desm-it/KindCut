import { expect, it } from 'vitest';
import { pairedFamily, onlyModelMaterials } from './joy-family';
import { resolveMakeRoute } from '../native-make-route';
const joy = { name: 'Joy-123', paired: true, address: '00:11:22:33:44:55' };
const xtra = { ...joy, name: 'Cricut Joy Xtra-456', address: '00:11:22:33:44:66' };
const auto = {
  preference: async () => 'auto' as const,
  nativeSetup: async () => ({ enabled: true, platform: 'darwin' }),
  family: async () => pairedFamily([xtra]),
};
it('keeps Xtra out of the original path and refuses ambiguity', async () => {
  expect(pairedFamily([joy])).toBe('joy');
  expect(pairedFamily([xtra])).toBe('xtra');
  expect(pairedFamily([{ ...xtra, paired: false }])).toBe('none');
  expect(pairedFamily([joy, xtra])).toBe('ambiguous');
  await expect(
    resolveMakeRoute({ ...auto, family: async () => pairedFamily([joy, xtra]) }),
  ).rejects.toThrow();
  expect(await resolveMakeRoute(auto)).toBe('native-xtra');
  expect(
    await resolveMakeRoute({
      ...auto,
      nativeSetup: async () => ({ enabled: false, platform: 'darwin' }),
    }),
  ).toBe('native-xtra');
  expect(
    await resolveMakeRoute({
      ...auto,
      family: async () => pairedFamily([joy]),
      fallbackReady: async () => true,
    }),
  ).toBe('native');
  expect(
    await resolveMakeRoute({
      ...auto,
      preference: async () => 'native-xtra',
      fallbackReady: async () => true,
    }),
  ).toBe('native-xtra');
  expect(await resolveMakeRoute({ ...auto, fallbackReady: async () => true })).toBe('native-xtra');
  expect(
    await resolveMakeRoute({ ...auto, xtraPreflightFailed: true, fallbackReady: async () => true }),
  ).toBe('xtra-fallback');
  const maker = { ...joy, name: 'Maker 3-ABC' };
  expect(pairedFamily([maker])).toBe('other');
  expect(pairedFamily([maker, xtra])).toBe('ambiguous');
  expect(await resolveMakeRoute({ ...auto, family: async () => pairedFamily([maker]) })).toBe(
    'slicebug',
  );
  expect(
    await resolveMakeRoute({
      ...auto,
      family: async () => pairedFamily([joy]),
      nativeSetup: async () => ({ platform: 'darwin', enabled: true, runtimeAvailable: false }),
      fallbackReady: async () => true,
    }),
  ).toBe('joy-fallback');
});
it('requires unambiguous Xtra material settings', () => {
  const rows = (...ids: number[]) => ({
    customMaterials: {
      materials: [{ machineMaterials: ids.map((machineTypeId) => ({ machineTypeId })) }],
    },
  });
  expect(onlyModelMaterials(rows(19))).toBe(true);
  for (const row of [rows(), rows(12), rows(12, 19), null, {}])
    expect(onlyModelMaterials(row)).toBe(false);
});
