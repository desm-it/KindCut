import { useState } from 'react';
import { XtraRecipeInspector } from './XtraRecipeInspector';
import { XtraSizeCheck } from './XtraSizeCheck';
import type { CricutCompanionDesktopApi } from '../../shell/preload';
import { createProfile, loadProfile } from '../../shell/joy-xtra-profile';

type Operation = 'firmware' | 'status' | 'encrypted-session' | 'test-session';
type Report = Awaited<ReturnType<CricutCompanionDesktopApi['readJoyXtra']>>;

export function JoyXtraDiagnostics({
  nl,
  bounds,
  expanded = false,
  onFallback,
}: {
  nl: boolean;
  bounds?: import('./XtraSizeCheck').Envelope;
  expanded?: boolean;
  onFallback?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [reports, setReports] = useState<Partial<Record<Operation, Report>>>({});
  const [notice, setNotice] = useState('');
  const [filePath, setFilePath] = useState('');
  const [pastedProfile, setPastedProfile] = useState('');
  const [loadedProfile, setLoadedProfile] = useState<ReturnType<typeof loadProfile>>(null);
  const state = reports['encrypted-session']?.result;
  const messages: Record<string, string> = {
    ready: nl
      ? 'Profiel geldig en firmware binnen bereik.'
      : 'Profile valid and firmware in range.',
    'session-verified': nl
      ? 'Versleutelde sessie gelukt en afgesloten.'
      : 'Encrypted session succeeded and closed.',
    'select-one-xtra': nl ? 'Koppel precies één Joy Xtra.' : 'Pair exactly one Joy Xtra.',
    'runtime-failed': nl ? 'Diagnose mislukt.' : 'Diagnostic failed.',
    'firmware-required': nl
      ? 'Lees firmware of laad een diagnoseprofiel.'
      : 'Read firmware or load a diagnostic profile.',
    'firmware-mismatch': nl
      ? 'Firmware buiten profielbereik.'
      : 'Firmware outside Xtra profile range.',
    'provider-unavailable': nl
      ? 'Firmware binnen bereik. Geen ondersteunde sessieprovider.'
      : 'Firmware matches the profile range. No supported Xtra session provider.',
    'profile-missing': nl ? 'Xtra-profiel ontbreekt.' : 'Xtra profile missing.',
    'invalid-profile': nl ? 'Ongeldig Xtra-profiel.' : 'Invalid Xtra profile.',
  };
  const profile = createProfile(reports.firmware, reports.status);
  const summary = JSON.stringify({ ...reports, ...(profile ? { profile } : {}) }, null, 2);
  async function read(operation: Operation) {
    const api = window.cricutCompanion;
    if (!api?.readJoyXtra) {
      setNotice(
        nl
          ? 'Diagnose is niet beschikbaar in deze build.'
          : 'Diagnostics are unavailable in this build.',
      );
      return;
    }
    setBusy(true);
    setNotice('');
    if (operation !== 'status') setReports((prev) => ({ ...prev, 'test-session': undefined }));
    try {
      const selector =
        reports.firmware?.firmwareSelector ?? loadedProfile?.firmware.firmwareSelector;
      const report = await api.readJoyXtra(
        operation,
        operation === 'encrypted-session' ? selector : undefined,
      );
      setReports((previous) =>
        operation === 'firmware' ? { firmware: report } : { ...previous, [operation]: report },
      );
    } catch {
      setNotice(nl ? 'Diagnose kon niet starten.' : 'Could not start diagnostics.');
    } finally {
      setBusy(false);
    }
  }
  async function copy(text = summary) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(nl ? 'Diagnose gekopieerd.' : 'Diagnostics copied.');
    } catch {
      setNotice(
        nl ? 'Selecteer en kopieer het rapport handmatig.' : 'Select and copy the report manually.',
      );
    }
  }
  async function saveProfile() {
    const api = window.cricutCompanion;
    if (!profile || !api?.saveJoyXtraProfile) return;
    setBusy(true);
    setNotice('');
    try {
      const saved = await api.saveJoyXtraProfile(JSON.stringify(profile));
      if (saved) setFilePath(saved);
    } catch {
      setNotice(
        nl
          ? 'Opslaan mislukt. Kies een nieuwe bestandsnaam.'
          : 'Could not save. Choose a new filename.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details open={expanded}>
      <summary>
        {nl ? 'Joy Xtra-diagnose (experimenteel)' : 'Joy Xtra diagnostics (experimental)'}
      </summary>
      <p className="settings-modal__hint">
        {nl
          ? 'Koppel één Joy Xtra via macOS Bluetooth. Sluit Design Space. Alleen de verbindingstest start na toestemming een versleutelde sessie. Geen snijopdracht. Firmwarevelden zijn voorlopig.'
          : 'Pair one Joy Xtra in macOS Bluetooth and quit Design Space. Only the connection test opens an encrypted session, with approval. No cutting. Firmware fields are provisional.'}
      </p>
      <XtraSizeCheck key={JSON.stringify(bounds)} bounds={bounds} nl={nl} />
      <XtraRecipeInspector nl={nl} />
      <button type="button" disabled={busy} onClick={() => void read('firmware')}>
        {nl ? 'Firmware lezen' : 'Read firmware'}
      </button>{' '}
      <button type="button" disabled={busy} onClick={() => void read('status')}>
        {nl ? 'Status lezen' : 'Read status'}
      </button>{' '}
      <button type="button" disabled={busy} onClick={() => void read('encrypted-session')}>
        {nl ? 'Versleutelde sessie: voorbereiding' : 'Encrypted session preflight'}
      </button>{' '}
      {state === 'ready' && (
        <button type="button" disabled={busy} onClick={() => void read('test-session')}>
          {nl ? 'Versleutelde verbinding testen' : 'Test encrypted connection'}
        </button>
      )}
      <button
        type="button"
        disabled={busy || !Object.keys(reports).length}
        onClick={() => void copy()}
      >
        {nl ? 'Diagnose kopiëren' : 'Copy diagnostics'}
      </button>
      <div role="status">{busy ? (nl ? 'Bezig…' : 'Working…') : notice}</div>
      <button type="button" disabled={busy || !profile} onClick={() => void saveProfile()}>
        {nl ? 'Diagnoseprofiel opslaan' : 'Save diagnostic profile'}
      </button>
      {filePath && (
        <p>
          {nl ? 'Opgeslagen in:' : 'Saved to:'} <code>{filePath}</code>
        </p>
      )}
      {reports.firmware?.firmwareSelector !== undefined && (
        <p>
          {nl ? 'Voorlopige firmwareselector' : 'Provisional firmware selector'}:{' '}
          {reports.firmware.firmwareSelector}
        </p>
      )}
      {state && (
        <p role="status">
          {messages[state] ?? state}{' '}
          {nl ? 'Offline profielcontrole.' : 'Offline profile check only.'}
        </p>
      )}
      {reports['test-session'] && (
        <p role="status">
          {messages[reports['test-session'].result] ?? reports['test-session'].result}
        </p>
      )}
      {onFallback && (state === 'firmware-mismatch' || state === 'runtime-failed') && (
        <button type="button" disabled={busy} onClick={onFallback}>
          {nl ? 'SliceBug proberen voor dit ontwerp' : 'Try SliceBug for this design'}
        </button>
      )}
      {!!Object.keys(reports).length && <pre>{summary}</pre>}
      {profile && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void copy(JSON.stringify(profile, null, 2))}
        >
          {nl ? 'Diagnoseprofiel kopiëren' : 'Copy diagnostic profile'}
        </button>
      )}
      <details>
        <summary>{nl ? 'Diagnoseprofiel laden' : 'Load diagnostic profile'}</summary>
        <p>
          {nl
            ? 'Alleen voor inspectie; dit profiel kan geen cutter verbinden.'
            : 'For inspection only; this profile cannot connect a cutter.'}
        </p>
        <textarea
          aria-label={nl ? 'Diagnoseprofiel JSON' : 'Diagnostic profile JSON'}
          maxLength={4096}
          value={pastedProfile}
          onChange={(event) => {
            setPastedProfile(event.target.value);
            setLoadedProfile(null);
            setReports((prev) => ({
              ...prev,
              'encrypted-session': undefined,
              'test-session': undefined,
            }));
          }}
        />
        <button
          type="button"
          disabled={!pastedProfile.trim()}
          onClick={() => {
            const parsed = loadProfile(pastedProfile);
            setLoadedProfile(parsed);
            setReports((prev) => ({
              ...prev,
              'encrypted-session': undefined,
              'test-session': undefined,
            }));
            setNotice(
              parsed
                ? nl
                  ? 'Profiel geladen.'
                  : 'Profile loaded.'
                : nl
                  ? 'Ongeldig diagnoseprofiel.'
                  : 'Invalid diagnostic profile.',
            );
          }}
        >
          {nl ? 'JSON laden' : 'Load JSON'}
        </button>
        {loadedProfile && <pre>{JSON.stringify(loadedProfile, null, 2)}</pre>}
      </details>
    </details>
  );
}
