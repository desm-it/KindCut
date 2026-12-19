import { useState } from 'react';
import { readRecipes, type Recipe } from '../../shell/xtra-offline';
export function XtraRecipeInspector({ nl }: { nl: boolean }) {
  const [rows, setRows] = useState<Recipe[] | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  async function inspect(file: File) {
    setBusy(true);
    setRows(null);
    setError(false);
    try {
      if (file.size > 8388608) throw Error();
      setRows(readRecipes(JSON.parse(await file.text())));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>
        {nl ? 'Xtra-materiaalgegevens inspecteren' : 'Inspect Xtra material recipes'}
      </summary>
      <p>
        {nl
          ? 'Kies MaterialSettings (JSON, maximaal 8 MiB). Alleen lokaal. Geen kalibratie of snijopdracht.'
          : 'Choose MaterialSettings JSON (up to 8 MiB). Local inspection only. No calibration or cutting.'}
      </p>
      <input
        type="file"
        aria-label="MaterialSettings JSON"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void inspect(file);
        }}
      />
      {error && (
        <p role="alert">{nl ? 'Bestand te groot of ongeldig.' : 'File too large or invalid.'}</p>
      )}
      {rows && (
        <>
          <p role="status">
            {nl ? 'Bruikbare Xtra-rijen voor inspectie' : 'Xtra rows available for inspection'}:{' '}
            {rows.length}
          </p>
          {rows.length > 0 && (
            <textarea
              readOnly
              aria-label="Type 19 recipe report"
              rows={8}
              style={{ width: '100%' }}
              value={JSON.stringify({ machineType: 19, calibrated: false, recipes: rows }, null, 2)}
            />
          )}
        </>
      )}
    </details>
  );
}
