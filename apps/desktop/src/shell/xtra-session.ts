import type { Family } from './joy-family';
import type { NativeJoyService } from './native-joy-service';

export function offlineResult(value: unknown): string {
  const r = value as Record<string, unknown> | null;
  if (
    r?.machine !== 19 ||
    r.hardwareAccess !== false ||
    r.provisioned !== false ||
    typeof r.result !== 'string' ||
    ![
      'invalid-selector',
      'profile-missing',
      'invalid-profile',
      'firmware-required',
      'firmware-mismatch',
      'provider-unavailable',
      'ready',
    ].includes(r.result)
  )
    return 'runtime-failed';
  return r.result;
}

// A dedicated diagnostic service never shares a session with Make.
export async function testXtraSession(
  service: Pick<NativeJoyService, 'connect' | 'disconnect'>,
  approve: () => Promise<boolean>,
  discover: () => Promise<{ family: Family; target?: string }>,
  current: () => boolean,
): Promise<string> {
  if (!(await approve()) || !current()) return 'cancelled';
  const { family, target } = await discover();
  if (!current()) return 'cancelled';
  if (family !== 'xtra' || !target) return 'select-one-xtra';
  try {
    const reply = await service.connect({
      address: target,
      profileId: 'cricut-joy-xtra',
      hardwareApproved: true,
      cryptoResetApproved: true,
    });
    if (reply.machine !== 'cricut_joy_xtra' || reply.fallbackUsed) return 'runtime-failed';
    return 'session-verified';
  } finally {
    await service.disconnect();
  }
}
