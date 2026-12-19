import * as fs from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
export type Offset = { x: number; y: number };
function validate(value: Offset) {
  if (![value?.x, value?.y].every((v) => Number.isFinite(v) && Math.abs(v) <= 1))
    throw Error('Invalid preview offsets');
  return { x: value.x, y: value.y };
}
// Manual device slots only. Never interpreted as measured motor or pressure calibration.
export function alignment(root: string) {
  const base = join(root, 'native-joy-xtra'),
    folder = join(base, 'preview-alignment');
  async function file(slot: string, mode: string, create = false) {
    if (typeof slot !== 'string' || !/^[A-D]$/.test(slot) || !['mat', 'smart'].includes(mode))
      throw Error('Invalid alignment slot');
    for (const dir of [base, folder]) {
      if (create)
        try {
          await fs.mkdir(dir, { mode: 0o700 });
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        }
      if (!(await fs.lstat(dir)).isDirectory()) throw Error('Invalid alignment directory');
    }
    return join(folder, `${slot}-${mode}.json`);
  }
  async function read(slot: string, mode: string) {
    try {
      const p = await file(slot, mode);
      const stat = await fs.lstat(p);
      if (!stat.isFile() || stat.size > 1024) throw Error('Invalid file');
      const data = JSON.parse(await fs.readFile(p, 'utf8'));
      if (data.version !== 1 || data.machine !== 19 || data.mode !== mode || data.slot !== slot)
        throw Error('Wrong alignment');
      return validate(data);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
  async function save(slot: string, mode: string, value: Offset) {
    const offset = validate(value);
    const p = await file(slot, mode, true),
      tmp = p + '.' + randomUUID();
    try {
      await fs.writeFile(tmp, JSON.stringify({ version: 1, machine: 19, mode, slot, ...offset }), {
        mode: 0o600,
        flag: 'wx',
      });
      await fs.rename(tmp, p);
    } finally {
      await fs.unlink(tmp).catch(() => {});
    }
    return read(slot, mode);
  }
  return { read, save };
}
