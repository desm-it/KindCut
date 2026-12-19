import * as fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { readRecipes, type Recipe } from './xtra-offline';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const maxBytes = 8 * 1024 * 1024;
type Source = 'SliceBug' | 'Design Space';
export type Profile = {
  id: string;
  source: Source;
  machineType: number;
  materials: number;
  recipes: number;
  hint: string;
};
export type Saved = { id: string; recipes: Recipe[]; machineType: 19; schemaVersion: 1 };
const missing = (err: unknown) => (err as NodeJS.ErrnoException)?.code === 'ENOENT';
async function dir(p: string) {
  const st = await fs.lstat(p);
  if (!st.isDirectory() || st.isSymbolicLink()) throw Error('Not a directory');
}
async function read(p: string) {
  const st = await fs.lstat(p);
  if (!st.isFile() || st.isSymbolicLink() || st.size > maxBytes) throw Error('Invalid catalogue');
  return fs.readFile(p, 'utf8');
}
function groups(data: any) {
  const counts = new Map<number, Set<number>>();
  for (const group of [data?.customMaterials, data?.dialSettings]) {
    if (!Array.isArray(group?.materials)) continue;
    for (const row of group.materials) {
      if (!Array.isArray(row?.machineMaterials) || !Number.isSafeInteger(row?.globalId)) continue;
      for (const m of row.machineMaterials) {
        const type = m?.machineTypeId;
        if (!Number.isSafeInteger(type) || type <= 0) continue;
        if (!counts.has(type)) counts.set(type, new Set());
        counts.get(type)!.add(row.globalId);
      }
    }
  }
  return counts;
}
// All paths come from the main process. The renderer can only select a snapshot by digest.
export function materialImporter(designRoots: string[], sliceRoot: string, user: string) {
  const folder = path.join(user, 'native-joy-xtra', 'material-catalogues');
  async function discover() {
    const profiles: Profile[] = [];
    const catalogues = new Map<string, Recipe[]>();
    let skipped = 0,
      files = 0;
    async function children(root: string) {
      try {
        await dir(root);
        const entries = await fs.readdir(root, { withFileTypes: true });
        if (entries.length > 256) skipped++;
        return entries
          .filter((e) => e.isDirectory() && !e.isSymbolicLink())
          .slice(0, 256)
          .map((e) => path.join(root, e.name));
      } catch (e) {
        if (!missing(e)) skipped++;
        return [];
      }
    }
    async function inspect(root: string, source: Source) {
      for (const device of await children(root)) {
        if (++files > 128) {
          skipped++;
          break;
        }
        try {
          const file = path.join(
            device,
            source === 'SliceBug' ? 'material_settings.json' : 'MaterialSettings',
          );
          const text = await read(file);
          const data = JSON.parse(text);
          const types = groups(data);
          if (!types.size) {
            skipped++;
            continue;
          }
          for (const [machineType, ids] of types) {
            const id = hash(JSON.stringify([file, machineType, hash(text)]));
            const recipes = machineType === 19 ? readRecipes(data) : [];
            profiles.push({
              id,
              source,
              machineType,
              materials: ids.size,
              recipes: recipes.length,
              hint: path
                .basename(device)
                .slice(-4)
                .replace(/[^a-zA-Z0-9]/g, '•'),
            });
            if (recipes.length) catalogues.set(id, recipes);
          }
        } catch (e) {
          if (!missing(e)) skipped++;
        }
      }
    }
    for (const root of designRoots) {
      try {
        await dir(root);
        for (const account of await children(path.join(root, 'LocalData')))
          await inspect(path.join(account, 'MaterialSettings'), 'Design Space');
      } catch (e) {
        if (!missing(e)) skipped++;
      }
    }
    try {
      await dir(sliceRoot);
      await inspect(path.join(sliceRoot, 'profiles'), 'SliceBug');
    } catch (e) {
      if (!missing(e)) skipped++;
    }
    return { profiles, catalogues, skipped };
  }
  async function scan() {
    const { profiles, skipped } = await discover();
    return { profiles, skipped };
  }
  async function ensure(create: boolean) {
    for (const p of [path.dirname(folder), folder]) {
      if (create)
        try {
          await fs.mkdir(p, { mode: 0o700 });
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        }
      await dir(p);
    }
  }
  async function save(id: string) {
    if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw Error('Invalid selection');
    const recipes = (await discover()).catalogues.get(id);
    if (!recipes) throw Error('Catalogue unavailable or changed. Scan again.');
    const text = JSON.stringify({ schemaVersion: 1, machineType: 19, recipes }, null, 2) + '\n';
    if (Buffer.byteLength(text) > maxBytes) throw Error('Too large');
    await ensure(true);
    const digest = hash(text),
      dest = path.join(folder, digest + '.json');
    const tmp = path.join(folder, '.' + randomUUID());
    let created = true;
    try {
      await fs.writeFile(tmp, text, { mode: 0o600, flag: 'wx' });
      try {
        await fs.link(tmp, dest);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        created = false;
      }
      if ((await read(dest)) !== text) throw Error('Conflicting snapshot');
    } finally {
      await fs.unlink(tmp).catch(() => {});
    }
    return { created, id: digest, count: recipes.length };
  }
  async function saved() {
    const result: Saved[] = [];
    try {
      await ensure(false);
    } catch (e) {
      if (missing(e)) return result;
      throw e;
    }
    for (const file of await fs.readdir(folder)) {
      if (!/^[a-f0-9]{64}\.json$/.test(file)) continue;
      const text = await read(path.join(folder, file));
      if (hash(text) + '.json' !== file) throw Error('Invalid saved snapshot');
      const data = JSON.parse(text);
      if (data.schemaVersion !== 1 || data.machineType !== 19 || !Array.isArray(data.recipes))
        throw Error('Invalid catalogue');
      // Reuse the same allowlist on reload rather than sending arbitrary disk JSON over IPC.
      const recipes = readRecipes({
        customMaterials: {
          materials: data.recipes.map((r: Recipe) => ({
            globalId: r.id,
            machineMaterials: [
              {
                machineTypeId: 19,
                tools: [
                  {
                    name: r.tool,
                    [r.mode]: { multiPass: r.pressures.length, multiPressure: r.pressures },
                  },
                ],
              },
            ],
          })),
        },
      });
      if (!recipes.length || JSON.stringify(recipes) !== JSON.stringify(data.recipes))
        throw Error('Invalid recipes');
      result.push({ schemaVersion: 1, machineType: 19, id: hash(text), recipes });
    }
    return result;
  }
  return { scan, save, saved };
}
