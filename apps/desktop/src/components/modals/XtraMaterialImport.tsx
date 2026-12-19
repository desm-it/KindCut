import { useState } from 'react';
import type { Profile, Saved } from '../../shell/xtra-import';
export function XtraMaterialImport({ nl }: { nl: boolean }) {
  const [profiles, setProfiles] = useState<Profile[] | null>(null),
    [saved, setSaved] = useState<Saved[]>([]);
  const [id, select] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, say] = useState(''),
    [skipped, skip] = useState(0);
  const tr = (en: string, n: string) => (nl ? n : en);
  async function act(action: 'scan' | 'save' | 'saved') {
    const api = window.cricutCompanion?.xtraMaterials;
    if (!api) {
      say(tr('Open the desktop app.', 'Open de desktopapp.'));
      return;
    }
    setBusy(true);
    say('');
    try {
      if (action === 'scan') {
        select('');
        setProfiles(null);
        skip(0);
        const data = await api.scan();
        setProfiles(data.profiles);
        skip(data.skipped);
      } else if (action === 'save') {
        const result = await api.save(id);
        say(
          (result.created
            ? tr('Imported recipes', 'Geïmporteerde recepten')
            : tr('Already saved', 'Al opgeslagen')) +
            `: ${result.count} · ${result.id.slice(0, 8)}`,
        );
      }
      setSaved(await api.saved());
    } catch {
      say(
        tr(
          'Could not complete the operation. Check file access and rescan.',
          'Bewerking mislukt. Controleer bestandstoegang en scan opnieuw.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !busy) void act('saved');
      }}
    >
      <summary>{tr('Import machine profiles', 'Machineprofielen importeren')}</summary>
      <p>
        {tr(
          'Scan local Design Space and SliceBug caches. Only Joy Xtra material recipes can be copied. No bootstrap, calibration or backend changes.',
          'Scan lokale gegevens van Design Space en SliceBug. Alleen Joy Xtra-materiaalrecepten worden gekopieerd. Geen bootstrap, kalibratie of backendwijzigingen.',
        )}
      </p>
      <button type="button" disabled={busy} onClick={() => void act('scan')}>
        {tr('Scan local profiles', 'Lokale profielen zoeken')}
      </button>
      {profiles?.map((p) => {
        const eligible = p.machineType === 19 && p.recipes > 0;
        return (
          <label key={p.id} style={{ display: 'block' }}>
            <input
              type="radio"
              name="xtra-source"
              checked={id === p.id}
              disabled={busy || !eligible}
              onChange={() => {
                select(p.id);
                say('');
              }}
            />
            {p.machineType === 19
              ? 'Joy Xtra'
              : p.machineType === 12
                ? 'Joy'
                : `Type ${p.machineType}`}{' '}
            · {p.source} · …{p.hint} · {p.materials} {tr('materials', 'materialen')}{' '}
            {p.machineType === 19 ? `· ${p.recipes} ${tr('recipes', 'recepten')}` : ''}
          </label>
        );
      })}
      {profiles && !profiles.some((p) => p.machineType === 19 && p.recipes) && (
        <p>
          {tr(
            'No importable Joy Xtra recipes found.',
            'Geen importeerbare Joy Xtra-recepten gevonden.',
          )}
        </p>
      )}
      {skipped > 0 && (
        <p>{tr('Some entries were skipped.', 'Sommige gegevens zijn overgeslagen.')}</p>
      )}
      {profiles && (
        <button type="button" disabled={!id || busy} onClick={() => void act('save')}>
          {tr('Import selected Xtra recipes', 'Geselecteerde Xtra-recepten importeren')}
        </button>
      )}
      <p role="status">{busy ? tr('Working…', 'Bezig…') : notice}</p>
      {saved.map((r) => (
        <details key={r.id}>
          <summary>
            {tr('Saved in KindCut', 'Opgeslagen in KindCut')} · {r.id.slice(0, 8)} ·{' '}
            {r.recipes.length} {tr('recipes', 'recepten')}
          </summary>
          <textarea
            rows={7}
            readOnly
            style={{ width: '100%' }}
            aria-label="Joy Xtra JSON"
            value={JSON.stringify(
              { machineType: 19, calibrated: false, recipes: r.recipes },
              null,
              2,
            )}
          />
        </details>
      ))}
    </details>
  );
}
