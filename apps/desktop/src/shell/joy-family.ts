export type Family = 'joy' | 'xtra' | 'other' | 'none' | 'ambiguous';
export function pairedFamily(devices: unknown): Family {
  if (!Array.isArray(devices) || devices.length > 256) throw Error('Invalid paired device list.');
  const paired = devices.filter((d) => d?.paired === true);
  if (!paired.length) return 'none';
  if (paired.length !== 1) return 'ambiguous';
  const { name, address } = paired[0];
  if (
    typeof name !== 'string' ||
    typeof address !== 'string' ||
    !/^(?:[\da-f]{2}:){5}[\da-f]{2}$/i.test(address)
  )
    return 'ambiguous';
  if (/^(?:Cricut[ -]+)?Joy[ -]+Xtra(?:[ -].*)?$/i.test(name)) return 'xtra';
  if (/^(?:Cricut[ -]+)?(?:Maker|Explore|Venture|Joy[ -]+2)(?:[ -]|$)/i.test(name)) return 'other';
  return /^Joy(?:[- ]|$)/i.test(name) && !/xtra|maker|explore|air/i.test(name)
    ? 'joy'
    : 'ambiguous';
}
export function onlyModelMaterials(data: unknown, model: 12 | 19 = 19): boolean {
  if (!data || typeof data !== 'object') return false;
  const groups = data as Record<string, { materials?: unknown }>;
  let count = 0;
  for (const group of [groups.customMaterials, groups.dialSettings]) {
    if (group === undefined) continue;
    if (!Array.isArray(group?.materials)) return false;
    for (const material of group.materials) {
      if (!Array.isArray(material?.machineMaterials)) return false;
      for (const row of material.machineMaterials) {
        if (row?.machineTypeId !== model) return false;
        count++;
      }
    }
  }
  return count > 0;
}
