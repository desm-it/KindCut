import { expect, it } from 'vitest';
import { createProfile, loadProfile } from '../../shell/joy-xtra-profile';

const firmware = {
  operation: 'firmware',
  result: 'reply-unverified',
  kindCut: '2.1.1',
  macOS: '15.1.0',
  firmwareFormat: 'legacy6',
  receivedBytes: 6,
  component_i32: 8500,
  component_u32: 42,
  firmwareSelector: 8.500000042,
  archivedSelectorMatch: true,
};

it('round trips a shareable diagnostic profile without copying private fields', () => {
  const profile = createProfile(
    { ...firmware, address: '00:11:22:33:44:55', key: 'secret' },
    { result: 'timeout' },
  );
  expect(profile).toMatchObject({
    machineType: 19,
    firmware: { component_i32: 8500 },
    clearStatus: 'timeout',
  });
  const text = JSON.stringify(profile);
  expect(text).not.toMatch(/address|secret/);
  expect(loadProfile(text)).toEqual(profile);
});

it('rejects failed discovery and untrusted profile fields', () => {
  expect(createProfile({ ...firmware, result: 'not-paired' })).toBeNull();
  expect(createProfile({ ...firmware, archivedSelectorMatch: false })).toBeNull();
  const profile = createProfile(firmware);
  expect(loadProfile(JSON.stringify({ ...profile, initializationRecords: [] }))).toBeNull();
  expect(loadProfile(JSON.stringify({ ...profile, rawBase64: 'test-only' }))).toBeNull();
  expect(loadProfile(JSON.stringify({ ...profile, machineType: 12 }))).toBeNull();
});
