import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { XtraSizeCheck } from './XtraSizeCheck';
import { simulate } from '../../shell/xtra-offline';
it('uses the workspace envelope in inches and exposes offline release controls', () => {
  const html = renderToStaticMarkup(
    <XtraSizeCheck nl={false} bounds={{ left: 80, top: 40, width: 640, height: 160 }} />,
  );
  expect(html).toContain('Placement exceeds the cut area');
  expect(html).toContain('Unload simulation');
  expect(html).toContain('Save alignment');
});
it('blocks unloaded stock and gives cancel priority', () => {
  const t = {
    mode: 'mat' as const,
    width: 1,
    height: 2,
    length: 12,
    x: 0,
    y: 0,
    gripped: true,
    measured: 12,
    cancelled: false,
    unloaded: true,
  };
  expect(simulate(t).stage).toBe('unloaded');
  expect(simulate({ ...t, cancelled: true }).stage).toBe('cancelled');
});
