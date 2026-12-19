import { expect, it, vi } from 'vitest';
import { offlineResult, testXtraSession } from './xtra-session';

it('accepts only validated offline results', () => {
  const reply = { result: 'ready', machine: 19, hardwareAccess: false, provisioned: false };
  expect(offlineResult(reply)).toBe('ready');
  for (const change of [{ machine: 12 }, { result: 'connected' }, { hardwareAccess: true }])
    expect(offlineResult({ ...reply, ...change })).toBe('runtime-failed');
});

it('requires approval and one paired Xtra, routes the profile and always closes', async () => {
  const address = '00:11:22:33:44:55';
  const service = {
    connect: vi.fn().mockResolvedValue({ machine: 'cricut_joy_xtra' }),
    disconnect: vi.fn(),
  };
  const paired = { family: 'xtra' as const, target: address };
  const run = (approved: boolean, family: 'joy' | 'xtra', current = true) =>
    testXtraSession(
      service,
      async () => approved,
      async () => ({ ...paired, family }),
      () => current,
    );
  expect(await run(false, 'xtra')).toBe('cancelled');
  expect(await run(true, 'joy')).toBe('select-one-xtra');
  expect(await run(true, 'xtra', false)).toBe('cancelled');
  expect(service.connect).not.toHaveBeenCalled();
  expect(service.disconnect).not.toHaveBeenCalled();
  expect(await run(true, 'xtra')).toBe('session-verified');
  expect(service.connect).toHaveBeenCalledWith({
    address,
    profileId: 'cricut-joy-xtra',
    hardwareApproved: true,
    cryptoResetApproved: true,
  });
  service.connect.mockRejectedValueOnce(Error('failed'));
  await expect(run(true, 'xtra')).rejects.toThrow('failed');
  expect(service.disconnect).toHaveBeenCalledTimes(2);
});
