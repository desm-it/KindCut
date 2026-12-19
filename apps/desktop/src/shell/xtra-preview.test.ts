import { expect, it } from 'vitest';
import { checkSize, xtra, matchesSelector } from './xtra-preview';
it('separates machine width from artwork and stock limits', () => {
  expect(checkSize('mat', 8.25, 11.75, 12)).toBe('fits');
  expect(checkSize('mat', 8.26, 11, 12)).toBe('oversize');
  expect(checkSize('smart', 8.5, 48, 50)).toBe('fits');
  expect(checkSize('smart', 8.5, 48.1, 50)).toBe('oversize');
  expect(checkSize('smart', 8, 3, 5.99)).toBe('stock');
  expect(checkSize('smart', 8, 7, 6)).toBe('stock');
  expect(checkSize('smart', 9.6, 3, 12)).toBe('oversize');
  for (const value of [0, -1, Infinity, NaN])
    expect(checkSize('mat', value, 3, 12)).toBe('invalid');
  expect(xtra.smart.padding).toEqual([0, 0, 0.125, 0.125]);
  expect(xtra.mat.padding).toEqual([0.125, 0.125, 0.125, 0.125]);
});
it('uses exclusive boundaries without rounding', () => {
  expect(matchesSelector(8.489999771118164)).toBe(false);
  expect(matchesSelector(8.49)).toBe(true);
  expect(matchesSelector(999)).toBe(false);
});
