import { it, expect } from 'vitest';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
it('isolates preview alignment by device slot and stock, rejects traversal and invalid numbers', async () => {
  const { alignment } = await import('./xtra-calibration');
  const root = await mkdtemp(join(tmpdir(), 'kc-xtra-'));
  try {
    const a = alignment(root);
    expect(await a.read('A', 'smart')).toBeNull();
    await a.save('A', 'mat', { x: 0.1, y: -0.2 });
    expect(await alignment(root).read('A', 'mat')).toEqual({ x: 0.1, y: -0.2 });
    expect(await a.read('B', 'mat')).toBeNull();
    expect(await a.read('A', 'smart')).toBeNull();
    await expect(a.save('../a', 'mat', { x: 0, y: 1 })).rejects.toThrow();
    await expect(a.save('A', 'mat', { x: NaN, y: 0 })).rejects.toThrow();
    expect(await readdir(root)).toEqual(['native-joy-xtra']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
