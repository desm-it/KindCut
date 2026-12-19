import { it, expect, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { materialImporter } from './xtra-import';
const dirs: string[] = [];
afterEach(async () => {
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true });
});
function fixture(id: number, pressure = 70) {
  return JSON.stringify({
    customMaterials: {
      materials: [
        {
          globalId: 211,
          materialName: 'Example',
          machineMaterials: [
            {
              machineTypeId: id,
              tools: [{ name: 'dragKnife', precisionMode: { multiPass: 1, pressure } }],
            },
          ],
        },
      ],
    },
    private: 'NEVER-EXPORT',
  });
}
async function setup() {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'kc-profile-'));
  dirs.push(d);
  const cds = path.join(d, 'cds'),
    sb = path.join(d, 'sb'),
    user = path.join(d, 'kindcut');
  const a = path.join(cds, 'LocalData/user/MaterialSettings/serialABC1/MaterialSettings'),
    b = path.join(sb, 'profiles/serialABC2/material_settings.json');
  for (const f of [a, b, user + '/native-joy/calibration.json'])
    await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(a, fixture(19));
  await fs.writeFile(b, fixture(12));
  await fs.writeFile(sb + '/profiles.json', 'default');
  await fs.writeFile(user + '/native-joy/calibration.json', 'untouched');
  const make = () => materialImporter([cds], sb, user);
  return { make, a, b, user, sb };
}
it('scans without writing, imports only Xtra, persists sanitized recipes without overwriting', async () => {
  const { make, a, b, user, sb } = await setup();
  const api = make();
  const { profiles } = await api.scan();
  expect(profiles.map((p) => p.machineType)).toEqual([19, 12]);
  expect(JSON.stringify(profiles)).not.toContain('serialABC');
  expect(await fs.readdir(user)).toEqual(['native-joy']);
  await expect(api.save(profiles[1]!.id)).rejects.toThrow();
  const first = await api.save(profiles[0]!.id);
  expect(first.created).toBe(true);
  expect((await api.save(profiles[0]!.id)).created).toBe(false);
  const saved = await make().saved();
  expect(saved).toHaveLength(1);
  expect(saved[0]!.recipes[0]!.pressures).toEqual([70]);
  expect(JSON.stringify(saved)).not.toMatch(/serialABC|NEVER-EXPORT/);
  await fs.writeFile(a, fixture(19, 80));
  await expect(api.save(profiles[0]!.id)).rejects.toThrow();
  await api.save((await api.scan()).profiles[0]!.id);
  expect(await make().saved()).toHaveLength(2);
  expect(await fs.readFile(b, 'utf8')).toBe(fixture(12));
  expect(await fs.readFile(a, 'utf8')).toBe(fixture(19, 80));
  expect(await fs.readFile(sb + '/profiles.json', 'utf8')).toBe('default');
  expect(await fs.readFile(user + '/native-joy/calibration.json', 'utf8')).toBe('untouched');
});
it('rejects forged ids, ignores malformed inputs and linked files', async () => {
  const { make, a, b } = await setup();
  const api = make();
  await expect(api.save('../../outside')).rejects.toThrow();
  await fs.unlink(a);
  await fs.symlink(b, a);
  await fs.writeFile(b, '{');
  expect((await api.scan()).profiles).toEqual([]);
});
it('imports SliceBug without Design Space and skips non-Xtra data', async () => {
  const { make, a, b } = await setup();
  await fs.unlink(a);
  await fs.writeFile(b, fixture(19));
  const api = make();
  const { profiles } = await api.scan();
  expect(profiles[0]!.source).toBe('SliceBug');
  await api.save(profiles[0]!.id);
  await fs.unlink(b);
  expect((await make().saved())[0]!.recipes).toHaveLength(1);
});
