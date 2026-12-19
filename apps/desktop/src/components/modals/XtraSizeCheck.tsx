import { useState } from 'react';
import { simulate, loadingPair, estimatedLength } from '../../shell/xtra-offline';
import { checkSize, xtra } from '../../shell/xtra-preview';
import { WORKSPACE_PIXELS_PER_INCH as ppi } from '../../workspace-utils';
export type Envelope = { left: number; top: number; width: number; height: number };
export function XtraSizeCheck({ nl, bounds }: { nl: boolean; bounds?: Envelope }) {
  const [slot, setSlot] = useState('A'),
    [dx, setDx] = useState('0'),
    [dy, setDy] = useState('0');
  const [notice, setNotice] = useState(''),
    [pending, setPending] = useState(false);
  const [stop, setStop] = useState<'cancelled' | 'unloaded' | null>(null);
  function release(reason: typeof stop) {
    setGrip(false);
    setMeasured('');
    setStop(reason);
  }
  function clearOffsets() {
    setDx('0');
    setDy('0');
    setNotice('');
    release(null);
  }
  async function alignment(action: 'read' | 'save') {
    setPending(true);
    setNotice('');
    try {
      const api = window.cricutCompanion;
      if (!api || !dx || !dy) throw Error();
      const result = await api.xtraAlignment(action, slot, mode, { x: Number(dx), y: Number(dy) });
      if (!result) {
        clearOffsets();
        setNotice(nl ? 'Geen opgeslagen correctie.' : 'No saved alignment.');
        return;
      }
      setDx(String(result.x));
      setDy(String(result.y));
      release(null);
      setNotice(action === 'read' ? (nl ? 'Geladen' : 'Loaded') : nl ? 'Opgeslagen' : 'Saved');
    } catch {
      setNotice(
        nl ? 'Controleer de correctie (±1 inch).' : 'Check alignment (±1 inch) and storage.',
      );
    } finally {
      setPending(false);
    }
  }
  const [smart, setSmart] = useState(false);
  const [width, w] = useState(bounds ? String(bounds.width / ppi) : ''),
    [height, h] = useState(bounds ? String(bounds.height / ppi) : ''),
    [length, l] = useState('');
  const mode = smart ? 'smart' : 'mat',
    limits = xtra[mode];
  const result = checkSize(mode, Number(width), Number(height), Number(length));
  const [x, setX] = useState(String((bounds?.left ?? 0) / ppi)),
    [y, setY] = useState(String((bounds?.top ?? 0) / ppi)),
    [measured, setMeasured] = useState(''),
    [gripped, setGrip] = useState(false);
  const offset = (v: string, d: string) =>
    v !== '' && d !== '' && Math.abs(Number(d)) <= 1 ? Number(v) + Number(d) : NaN;
  const left = offset(x, dx),
    top = offset(y, dy);
  const trial = simulate({
    mode,
    width: Number(width),
    height: Number(height),
    length: Number(length),
    x: left,
    y: top,
    measured: Number(measured),
    gripped,
    cancelled: stop === 'cancelled',
    unloaded: stop === 'unloaded',
  });
  const labels = {
    stock: nl
      ? 'Materiaal te kort met de standaardmarges.'
      : 'Stock too short with default margins.',
    dimensions: '',
    placement: nl ? 'Buiten het snijvlak.' : 'Placement exceeds the cut area.',
    grip: nl ? 'Wacht op gesimuleerde grip.' : 'Waiting for simulated grip.',
    measurement: nl
      ? 'Gesimuleerde lengte ontbreekt of is te kort.'
      : 'Simulated measurement missing or too short.',
    preview: nl
      ? 'Past in simulatie. Fysieke uitlijning niet gecontroleerd.'
      : 'Fits in simulation. Physical alignment unverified.',
    cancelled: nl ? 'Simulatie geannuleerd.' : 'Simulation cancelled.',
    unloaded: nl ? 'Materiaal uitgeworpen (simulatie).' : 'Stock unloaded (simulation).',
  };
  const messages = {
    invalid: nl ? 'Vul positieve afmetingen in.' : 'Enter positive dimensions.',
    oversize: nl ? 'Ontwerp is te groot.' : 'Design exceeds the single-image limit.',
    stock: nl
      ? 'Materiaal te kort (minimaal 6 inch en minstens de ontwerphoogte).'
      : 'Stock too short: minimum 6 in and at least the design height.',
    fits: nl
      ? 'Binnen de maximale afmetingen. Grip en positie niet gecontroleerd.'
      : 'Artwork dimensions only. Check placement and stock below.',
  };
  function field(label: string, value: string, set: (v: string) => void) {
    return (
      <label style={{ display: 'block' }}>
        {label}{' '}
        <input
          type="number"
          min="0"
          step="any"
          value={value}
          onChange={(e) => set(e.target.value)}
        />{' '}
        in
      </label>
    );
  }
  return (
    <details open={!!bounds}>
      <summary>{nl ? 'Afmetingen offline controleren' : 'Offline size check'}</summary>
      <label>
        <input
          type="checkbox"
          checked={smart}
          disabled={pending}
          onChange={(e) => {
            clearOffsets();
            setSmart(e.target.checked);
            setGrip(false);
            setMeasured('');
          }}
        />{' '}
        Smart Materials ({nl ? 'zonder mat' : 'matless'})
        <span> · {smart ? '9.5 in' : '8.5 × 12 in mat'}</span>
      </label>
      <p>
        {nl ? 'Eén afbeelding, zonder Print Then Cut' : 'Single image, excluding Print Then Cut'} ·
        max. {limits.maxWidth} × {limits.maxHeight} in
      </p>
      {field(nl ? 'Breedte' : 'Design width', width, w)}
      {field(nl ? 'Hoogte' : 'Design height', height, h)}
      {smart &&
        field(nl ? 'Materiaallengte' : 'Stock length', length, (v) => {
          release(null);
          l(v);
        })}
      <p role="status">{messages[result]}</p>
      {bounds && (
        <p>
          {nl
            ? 'Startwaarden uit werkruimte (omtrek in inch).'
            : 'Starting values from workspace bounds in inches.'}
        </p>
      )}
      <details open={!!bounds}>
        <summary>{nl ? 'Invoer en plaatsing simuleren' : 'Simulate loading and placement'}</summary>
        <p>
          {nl
            ? 'Vanaf linksboven in het snijvlak, niet het machine-nulpunt. Geen verbinding.'
            : 'Offsets from the top left of the cut area, not machine zero. No connection.'}
        </p>
        {field('X', x, setX)}
        {field('Y', y, setY)}
        <fieldset disabled={pending}>
          <legend>
            {nl
              ? 'Uitlijning per apparaat (alleen simulatie)'
              : 'Device alignment (simulation only)'}
          </legend>
          <label>
            {nl ? 'Apparaat' : 'Device slot'}{' '}
            <select
              value={slot}
              onChange={(e) => {
                clearOffsets();
                setSlot(e.target.value);
              }}
            >
              {['A', 'B', 'C', 'D'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            {' '}
            ΔX (in){' '}
            <input
              type="number"
              min="-1"
              max="1"
              step="any"
              value={dx}
              onChange={(e) => {
                setDx(e.target.value);
                setNotice('');
              }}
            />
          </label>
          <label>
            {' '}
            ΔY (in){' '}
            <input
              type="number"
              min="-1"
              max="1"
              step="any"
              value={dy}
              onChange={(e) => {
                setDy(e.target.value);
                setNotice('');
              }}
            />
          </label>
          <button type="button" onClick={() => void alignment('read')}>
            {nl ? 'Uitlijning laden' : 'Load alignment'}
          </button>
          <button type="button" onClick={() => void alignment('save')}>
            {nl ? 'Uitlijning opslaan' : 'Save alignment'}
          </button>{' '}
          {notice}
        </fieldset>
        <button type="button" onClick={() => release('cancelled')}>
          {nl ? 'Simulatie annuleren' : 'Cancel simulation'}
        </button>
        <button type="button" onClick={() => release('unloaded')}>
          {nl ? 'Uitwerpen simuleren' : 'Unload simulation'}
        </button>
        <label>
          <input
            type="checkbox"
            checked={gripped}
            onChange={(e) => {
              setStop(null);
              setGrip(e.target.checked);
              setMeasured('');
            }}
          />
          {nl ? 'Grip simuleren' : 'Simulate grip'}
        </label>
        {gripped &&
          field(
            nl ? 'Gemeten lengte (simulatie)' : 'Measured length (simulation)',
            measured,
            setMeasured,
          )}
        {smart && result === 'fits' && top >= 0 && top + Number(height) <= limits.maxHeight && (
          <p>
            {nl
              ? 'Geschatte lengte met standaardmarges'
              : 'Estimated stock length with default margins'}
            : {(Math.ceil(estimatedLength(top + Number(height)) * 100) / 100).toFixed(2)} in
          </p>
        )}
        <p role="status">{labels[trial.stage] || messages[result]}</p>
        {trial.stage === 'preview' && (
          <svg
            role="img"
            aria-label={nl ? 'Plaatsing' : 'Placement'}
            width="100%"
            height="200"
            viewBox={`0 0 ${limits.maxWidth} ${smart ? Math.min(limits.maxHeight, Number(length)) : limits.maxHeight}`}
          >
            <rect width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="0.08" />
            <rect x={left} y={top} width={Number(width)} height={Number(height)} fill="#16877c" />
          </svg>
        )}
        <button
          type="button"
          onClick={() => {
            setGrip(false);
            setMeasured('');
            clearOffsets();
            setX('0');
            setY('0');
          }}
        >
          {nl ? 'Simulatie wissen' : 'Reset simulation'}
        </button>
      </details>
      <details>
        <summary>
          {nl
            ? 'Statische machinegegevens (geen meetwaarden)'
            : 'Static machine defaults (not measured)'}
        </summary>
        <pre>
          {JSON.stringify(
            {
              ...xtra,
              normalMatLoadingFallback: {
                velocityIps: loadingPair()[0],
                accelIps2: loadingPair()[1],
              },
            },
            null,
            2,
          )}
        </pre>
      </details>
    </details>
  );
}
