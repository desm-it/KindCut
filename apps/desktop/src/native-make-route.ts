export interface MakeRoutingApi {
  preference: () => Promise<'auto' | 'native' | 'native-xtra' | 'slicebug'>;
  family?: () => Promise<import('./shell/joy-family').Family>;
  xtraPreflightFailed?: boolean;
  fallbackReady?: (model: 'joy' | 'xtra') => Promise<boolean>;
  nativeSetup?: () => Promise<{
    enabled: boolean;
    platform: string;
    runtimeAvailable?: boolean;
    provisioned?: boolean;
  }>;
}
/** Routing is metadata-only. Unknown state must not implicitly launch legacy planning. */
export async function resolveMakeRoute(
  api: MakeRoutingApi,
): Promise<'native' | 'native-xtra' | 'xtra-fallback' | 'joy-fallback' | 'slicebug'> {
  const preference = await api.preference();
  if (preference === 'slicebug') return 'slicebug';
  if (preference === 'native-xtra') return 'native-xtra';
  if (preference === 'native') return 'native';
  if (preference !== 'auto' || !api.nativeSetup)
    throw Error('Cutter startup is unknown. Select a backend before making.');
  const setup = await api.nativeSetup();
  if (
    !setup ||
    typeof setup.enabled !== 'boolean' ||
    !['darwin', 'win32', 'linux'].includes(setup.platform)
  )
    throw Error('Cutter platform metadata is unavailable.');
  if (setup.enabled && setup.platform !== 'darwin')
    throw Error('Native Joy platform metadata is inconsistent.');
  if (setup.platform === 'darwin') {
    const family = await api.family?.();
    if (family === 'ambiguous')
      throw Error('Multiple or unrecognized Joy devices. Choose the cutter in Settings.');
    if (api.xtraPreflightFailed && family !== 'xtra') throw Error('Cutter changed. Reopen Make.');
    if (family === 'other') return 'slicebug';
    if (family === 'xtra') {
      if (!api.xtraPreflightFailed) return 'native-xtra';
      if (await api.fallbackReady?.('xtra')) return 'xtra-fallback';
      throw Error('No matching Joy Xtra SliceBug default profile.');
    }
    if (
      family === 'joy' &&
      (!setup.enabled || setup.runtimeAvailable === false || setup.provisioned === false)
    ) {
      if (await api.fallbackReady?.('joy')) return 'joy-fallback';
      throw Error('Native Joy is unavailable and no matching SliceBug profile was found.');
    }
    if (setup.enabled) return 'native';
    throw Error('No supported paired cutter found. Check Settings.');
  }
  return 'slicebug';
}
