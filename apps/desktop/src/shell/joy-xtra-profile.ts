import { matchesSelector } from './xtra-preview';
const statusResults = new Set([
  'reply-unverified',
  'invalid-reply',
  'timeout',
  'exchange-failed',
  'discovery-failed',
  'not-paired',
  'multiple-devices',
  'device-busy',
  'connection-failed',
  'cutter-busy',
  'runtime-failed',
  'cancelled',
  'macos-only',
]);
const object = (value: unknown) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const version = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{1,5}(?:\.\d{1,5}){1,3}$/.test(v);
const int = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && min <= v && v <= max;

export function createProfile(firmware: unknown, status?: unknown) {
  const f = object(firmware);
  if (
    !f ||
    f.operation !== 'firmware' ||
    f.result !== 'reply-unverified' ||
    !version(f.kindCut) ||
    !version(f.macOS) ||
    !int(f.component_i32, -32768, 32767) ||
    !int(f.component_u32, 0, 0xffffffff) ||
    !int(f.receivedBytes, 6, 512) ||
    !(f.firmwareFormat === 'legacy6'
      ? f.receivedBytes === 6
      : f.firmwareFormat === 'extended' && f.receivedBytes >= 8) ||
    typeof f.firmwareSelector !== 'number' ||
    !Number.isFinite(f.firmwareSelector) ||
    f.archivedSelectorMatch !== matchesSelector(f.firmwareSelector)
  )
    return null;
  const result = object(status)?.result;
  return {
    schemaVersion: 1,
    kind: 'kindcut-joy-xtra-diagnostic-profile',
    machineType: 19,
    kindCut: f.kindCut,
    macOS: f.macOS,
    firmware: {
      firmwareFormat: f.firmwareFormat,
      receivedBytes: f.receivedBytes,
      component_i32: f.component_i32,
      component_u32: f.component_u32,
      firmwareSelector: f.firmwareSelector,
      archivedSelectorMatch: f.archivedSelectorMatch,
    },
    clearStatus: typeof result === 'string' && statusResults.has(result) ? result : null,
    runtimeProfile: false,
  } as const;
}

/** Parse issue attachments for display only. Never pass them to a device backend. */
export function loadProfile(text: string) {
  if (text.length > 4096) return null;
  try {
    const p = object(JSON.parse(text));
    if (!p) return null;
    const clean = createProfile(
      {
        ...object(p.firmware),
        operation: 'firmware',
        result: 'reply-unverified',
        kindCut: p.kindCut,
        macOS: p.macOS,
      },
      { result: p.clearStatus },
    );
    if (
      !clean ||
      !Object.keys(p).every((key) => Object.hasOwn(clean, key)) ||
      Object.keys(p).length !== Object.keys(clean).length ||
      p.schemaVersion !== clean.schemaVersion ||
      p.machineType !== clean.machineType ||
      p.kind !== clean.kind ||
      p.runtimeProfile !== false ||
      p.clearStatus !== clean.clearStatus ||
      Object.keys(object(p.firmware) ?? {}).length !== Object.keys(clean.firmware).length
    )
      return null;
    return clean;
  } catch {
    return null;
  }
}
