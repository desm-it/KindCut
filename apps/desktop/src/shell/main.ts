import { offlineResult, testXtraSession } from './xtra-session';
import { alignment } from './xtra-calibration';
import { materialImporter } from './xtra-import';
import { ensureConnectedJoyCalibration } from './native-joy-onboarding';
import { loadProfile as loadJoyXtraDiagnosticProfile } from './joy-xtra-profile';
import {
  NativeJoyInlineIntent,
  isNativeIntent,
  type NativeIntent,
} from './native-joy-inline-intent';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const potrace = require('potrace') as {
  trace: (
    input: Buffer,
    options: {
      threshold?: number;
      turdSize?: number;
      optCurve?: boolean;
      optTolerance?: number;
      color?: string;
      background?: string;
    },
    cb: (err: Error | null, svg: string) => void,
  ) => void;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Jimp = require('jimp') as {
  read: (buffer: Buffer) => Promise<JimpImage>;
  MIME_PNG: string;
};
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, safeStorage } from 'electron';
import type {
  IpcMainEvent,
  IpcMainInvokeEvent,
  MenuItemConstructorOptions,
  MessageBoxOptions,
  MessageBoxReturnValue,
  OpenDialogOptions,
  SaveDialogOptions,
} from 'electron';
import { autoUpdater } from 'electron-updater';
import {
  configureDiagnosticsLog,
  getDiagnosticsLogFilePath,
  getDiagnosticsLogsDir,
  logDiagnostics,
} from './diagnostics-log';
import {
  type SpotifyCodeRequest,
  type SpotifyLookupOptions,
  type SpotifyLookupResult,
  type SpotifySearchResult,
  fetchSpotifyCodeSvg,
  readSpotifyCodeSvgInfo,
  resolveSpotifyEntity,
  runSpotifyLookup,
  searchSpotifySongs,
  spotifyCodeDisplayName,
} from './spotify-code';
import {
  SlicebugCutSession,
  bootstrapSlicebug,
  defaultDesignSpaceProfilePathCandidates,
  slicebugConfigRoot,
  checkForBlockingCutterProcesses,
  generateSampleSlicebugPlan,
  generateSvgSlicebugPlan,
  getSlicebugSetupStatus,
  getSlicebugStatus,
  setSlicebugLoggingEnabled,
} from './slicebug-service';
import type { CutSessionSnapshot, SvgPlanInput } from './slicebug-service';
import { createMainWindowOptions, resolveRendererEntry } from './window-config';
import { isVersionAtLeast, shouldSuppressSkippedUpdate } from './update-version';
import type { SkippedUpdateState } from './update-version';
import { NativeJoyService, type NativeJoyLoadingState } from './native-joy-service.js';
import { NativeJoyJobService } from './native-joy-job-service';
import { NativeJoyJobJournal } from './native-joy-job-journal';
import { registerNativeJoyJobIpc } from './native-joy-job-ipc';
import { NativeJoyLoadingJournal } from './native-joy-loading-journal';
import { applyAppDataIsolation } from './app-data-isolation';
import {
  JoyConfigurationStore,
  readConfigurationFile,
  exportConfigurationLibrary,
} from './joy-configuration-store';
import { JoyConfigurationService } from './joy-configuration-service';
import { registerNativeJoyConfigurationIpc } from './native-joy-configuration-ipc';
import { acquireCutterEntry } from './cutter-entry.js';
import { JoyProvisioningStore } from './joy-provisioning-store';
import { registerNativeJoyIpc } from './native-joy-ipc';
import { isTrustedJoyUrl } from './native-joy-origin';
import { pairedFamily, onlyModelMaterials, type Family } from './joy-family';
import { discoverJoyDevices } from './joy-discovery';

const isDevelopment = Boolean(process.env.VITE_DEV_SERVER_URL);
// Dev builds find SliceBug relative to the working directory, but on macOS the dev
// launcher starts Electron through LaunchServices (see scripts/dev-shell.cjs), which
// runs apps from "/". Work from the app folder whatever started us.
if (!app.isPackaged) {
  process.chdir(app.getAppPath());
}
applyAppDataIsolation(app, process.env.KINDCUT_USER_DATA_DIR);

let activeCutSession: SlicebugCutSession | null = null;
let legacyCutterStarting = false;
let xtraReading = false;
let nativeJoyService: NativeJoyService | null = null;
let nativeJoyLoadingJournal: NativeJoyLoadingJournal | null = null;
function getNativeJoyLoadingJournal() {
  return (nativeJoyLoadingJournal ??= new NativeJoyLoadingJournal(
    path.join(app.getPath('userData'), 'native-joy', 'diagnostics'),
  ));
}
let xtraDiagnostic: NativeJoyService | null = null;
function createNativeJoyService(): NativeJoyService {
  const runtimePath = app.isPackaged
    ? path.join(process.resourcesPath, 'joy', 'kindcut-joy-runtime')
    : path.resolve(
        app.getAppPath(),
        '../../packages/joy-runtime/dist/kindcut-joy-runtime/kindcut-joy-runtime',
      );
  return new NativeJoyService({
    platform: process.platform,
    enabled: process.platform === 'darwin',
    runtimePath,
    store: new JoyProvisioningStore(
      path.join(app.getPath('userData'), 'native-joy', 'provisioning.bin'),
      safeStorage,
    ),
  });
}
function getNativeJoyService(): NativeJoyService {
  return (nativeJoyService ??= createNativeJoyService());
}
let joyConfigurationService: JoyConfigurationService | null = null;
function getJoyConfigurationService() {
  if (!joyConfigurationService)
    joyConfigurationService = new JoyConfigurationService({
      store: new JoyConfigurationStore(
        path.join(app.getPath('userData'), 'native-joy', 'configuration-library.json'),
      ),
      offline: (request) => getNativeJoyService().runOfflineConfiguration(request),
      capture: async () => {
        throw new Error('Use the session-bound calibration approval flow.');
      },
    });
  return joyConfigurationService;
}
const nativeInlineIntents = new NativeJoyInlineIntent();
function trustedNativeSender(event: unknown): boolean {
  const e = event as IpcMainInvokeEvent;
  return Boolean(
    e?.sender &&
    !e.sender.isDestroyed() &&
    BrowserWindow.fromWebContents(e.sender) !== null &&
    e.senderFrame === e.sender.mainFrame &&
    e.senderFrame &&
    isTrustedJoyUrl(
      e.senderFrame.url,
      resolveRendererEntry({
        appRoot: path.resolve(__dirname, '..'),
        viteDevServerUrl: process.env.VITE_DEV_SERVER_URL,
      }),
    ),
  );
}
function nativeIntentBinding(action: NativeIntent): string {
  return JSON.stringify([
    getNativeJoyService().inlineActionIdentity,
    action.startsWith('job-') ? getNativeJobService().inlineActionIdentity : null,
  ]);
}
const nativeIntentChannels: Record<string, NativeIntent> = {
  'native-joy:connect': 'connect',
  'native-joy:connect-for-make': 'connect',
  'native-joy:disconnect': 'disconnect',
  'native-joy:job-start': 'job-start',
  'native-joy:job-go': 'job-go',
  'native-joy:job-resume': 'job-resume',
  'native-joy:job-end': 'job-end',
};
function registerNativeUserHandler(
  name: string,
  handler: (event: unknown, input?: unknown) => Promise<unknown>,
) {
  ipcMain.handle(name, async (event, input) => {
    const action = nativeIntentChannels[name];
    if (!action) return handler(event, input);
    if (!trustedNativeSender(event) || !event.senderFrame)
      throw Error('Trusted Make window required.');
    return nativeInlineIntents.run(event.senderFrame, action, nativeIntentBinding(action), () =>
      handler(event, input),
    );
  });
}
async function approveNativeMakeAction(action: NativeIntent): Promise<boolean> {
  if (!(await checkForBlockingCutterProcesses()).ok)
    throw Error('Close the other cutter application before continuing.');
  return nativeInlineIntents.approve(action);
}
let nativeJobService: NativeJoyJobService | null = null;
let nativeJobJournal: NativeJoyJobJournal | null = null;
const legacyOwnsCutter = () =>
  legacyCutterStarting ||
  Boolean(
    activeCutSession &&
    !['finished', 'stopped', 'blocked'].includes(activeCutSession.getSnapshot().status),
  );
function getNativeJobJournal() {
  return (nativeJobJournal ??= new NativeJoyJobJournal(
    path.join(app.getPath('userData'), 'native-joy', 'job-diagnostics'),
  ));
}
function getNativeJobService() {
  return (nativeJobService ??= new NativeJoyJobService({
    ensureMakeSelection: async (materialId, tools) => {
      const native = getNativeJoyService(),
        status = await native.getStatus(),
        deviceFingerprint = native.currentDeviceFingerprint;
      if (!status.session || !deviceFingerprint)
        throw Error('Connect your Joy before preparation.');
      return getJoyConfigurationService().ensureMakeSelection(materialId, tools, {
        deviceFingerprint,
        firmwareSelector: status.session.firmwareSelector,
      });
    },
    loadLibrary: () => getJoyConfigurationService().exportLibrary(),
    native: getNativeJoyService(),
    legacyBusy: legacyOwnsCutter,
    journal: {
      preflight: () => getNativeJobJournal().preflight(),
      observe: (s) => getNativeJobJournal().observe(s),
    },
    // The isolated preload captures the single intentional button click; IPC
    // consumes its frame/state-bound receipt before this host-only approval.
    confirmLoad: () => approveNativeMakeAction('job-start'),
    confirmTool: () => approveNativeMakeAction('job-go'),
    confirmResume: () => approveNativeMakeAction('job-resume'),
    confirmEnd: () => approveNativeMakeAction('job-end'),
  }));
}
const closeAllowedWindows = new WeakSet<BrowserWindow>();
let updateCheckInProgress = false;
let installingUpdate = false;
let updateEventsConfigured = false;

type RendererAction =
  | 'new-project'
  | 'open-project'
  | 'save-project'
  | 'save-project-as'
  | 'example-project'
  | 'set-language'
  | 'edit-cut'
  | 'edit-copy'
  | 'edit-paste'
  | 'edit-delete'
  | 'edit-select-all'
  | 'edit-undo'
  | 'edit-redo'
  | 'edit-group'
  | 'edit-ungroup'
  | 'edit-flip-x'
  | 'edit-flip-y'
  | 'edit-bring-forward'
  | 'edit-send-backward'
  | 'edit-bring-to-front'
  | 'edit-send-to-back'
  | 'close-window';

type ProjectSaveInput = {
  content: string;
  defaultFileName: string;
  currentPath?: string | null;
};

type ProjectFileResult = { canceled: true } | { canceled: false; path: string; content?: string };

type WorkspaceEditState = {
  isWorkspaceContextTarget: boolean;
  selectedObjectCount: number;
  objectCount: number;
  hasInternalClipboard: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  canReorder: boolean;
};

type ProjectState = {
  hasOpenProject: boolean;
  hasUnsavedChanges: boolean;
};

type PendingUpdateState = {
  version: string;
  status: 'ready' | 'installing';
  createdAt: string;
  updatedAt: string;
  downloadedFile?: string;
};

type UpdateProgressState = {
  percent: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
};

type UpdateRendererState = {
  status:
    | 'idle'
    | 'checking'
    | 'available'
    | 'downloading'
    | 'ready'
    | 'installing'
    | 'not-available'
    | 'failed';
  visible: boolean;
  manual: boolean;
  version?: string;
  currentVersion: string;
  message?: string;
  detail?: string;
  progress?: UpdateProgressState;
  downloadedFile?: string;
};

type AppSettings = {
  slicebugLoggingEnabled?: boolean;
  cutterBackend?: 'auto' | 'native' | 'native-xtra' | 'slicebug';
};

type JimpImage = {
  bitmap: {
    data: Buffer;
    width: number;
    height: number;
  };
  getBufferAsync: (mime: string) => Promise<Buffer>;
};

type RasterTraceOptions = {
  threshold?: number;
  detail?: number;
  invert?: boolean;
};

type RasterTraceBackendOptions = {
  threshold: number;
  turdSize: number;
  optTolerance: number;
  invert: boolean;
};

const PROJECT_FILE_FILTER = { name: 'KindCut Projects', extensions: ['kindcut'] };
const EDIT_STATE_REQUEST_TIMEOUT_MS = 250;
const PROJECT_STATE_REQUEST_TIMEOUT_MS = 500;
const PENDING_UPDATE_FILE_NAME = 'pending-update.json';
const SKIPPED_UPDATE_FILE_NAME = 'skipped-update.json';
const SETTINGS_FILE_NAME = 'settings.json';
const ABOUT_COPY =
  'KindCut helps you design, preview, save, and prepare Cricut projects locally. ' +
  'Cutter handoff is powered by the bundled SliceBug helper and always requires explicit confirmation.';
let slicebugLoggingEnabled = false;
let updateRendererState: UpdateRendererState = {
  status: 'idle',
  visible: false,
  manual: false,
  currentVersion: app.getVersion(),
};
let availableUpdateVersion: string | null = null;
let availableDownloadedFile: string | null = null;

function ensureKindCutExtension(filePath: string): string {
  return filePath.toLowerCase().endsWith('.kindcut') ? filePath : `${filePath}.kindcut`;
}

async function saveProjectFile(input: ProjectSaveInput): Promise<ProjectFileResult> {
  let filePath = input.currentPath ?? null;
  if (!filePath) {
    const focusedWindow = BrowserWindow.getFocusedWindow();
    const saveOptions: SaveDialogOptions = {
      title: 'Save KindCut Project',
      defaultPath: input.defaultFileName,
      filters: [PROJECT_FILE_FILTER],
    };
    const result = focusedWindow
      ? await dialog.showSaveDialog(focusedWindow, saveOptions)
      : await dialog.showSaveDialog(saveOptions);
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    filePath = result.filePath;
  }

  const normalizedPath = ensureKindCutExtension(filePath);
  await fs.writeFile(normalizedPath, input.content, 'utf8');
  return { canceled: false, path: normalizedPath };
}

async function openProjectFile(): Promise<ProjectFileResult> {
  const focusedWindow = BrowserWindow.getFocusedWindow();
  const openOptions: OpenDialogOptions = {
    title: 'Open KindCut Project',
    properties: ['openFile'],
    filters: [PROJECT_FILE_FILTER],
  };
  const result = focusedWindow
    ? await dialog.showOpenDialog(focusedWindow, openOptions)
    : await dialog.showOpenDialog(openOptions);
  const filePath = result.filePaths[0];
  if (result.canceled || !filePath) {
    return { canceled: true };
  }

  const content = await fs.readFile(filePath, 'utf8');
  return { canceled: false, path: filePath, content };
}

// Reopens a project from the welcome screen's recent list (no file dialog).
async function openProjectFileAtPath(filePath: string): Promise<ProjectFileResult> {
  if (
    typeof filePath !== 'string' ||
    !path.isAbsolute(filePath) ||
    path.extname(filePath).toLowerCase() !== '.kindcut'
  ) {
    throw new Error('That is not a KindCut project file.');
  }
  const content = await fs.readFile(filePath, 'utf8');
  return { canceled: false, path: filePath, content };
}

function sendRendererAction(action: RendererAction, value?: string): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('app:action', { action, value });
  }
}

function toggleFocusedWindowDevTools(): void {
  const focusedWindow = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  if (!focusedWindow) {
    return;
  }

  if (focusedWindow.webContents.isDevToolsOpened()) {
    focusedWindow.webContents.closeDevTools();
  } else {
    focusedWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

function showAboutDialog(): void {
  const focusedWindow = BrowserWindow.getFocusedWindow();
  const options = {
    type: 'info' as const,
    title: 'About KindCut',
    message: `KindCut ${app.getVersion()}`,
    detail: `${ABOUT_COPY}\n\nCopyright 2026 Joel De Smit.`,
    buttons: ['OK'],
  };

  if (focusedWindow) {
    void dialog.showMessageBox(focusedWindow, options);
    return;
  }

  void dialog.showMessageBox(options);
}

function configureAboutPanel(): void {
  app.setAboutPanelOptions({
    applicationName: 'KindCut',
    applicationVersion: app.getVersion(),
    version: 'Cricut companion 1.0',
    copyright: 'Copyright 2026 Joel De Smit',
    credits: ABOUT_COPY,
  });
}

function getPreferredWindow(): BrowserWindow | null {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
}

function showMessage(
  window: BrowserWindow | null,
  options: MessageBoxOptions,
): Promise<MessageBoxReturnValue> {
  return window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options);
}

function pendingUpdatePath(): string {
  return path.join(app.getPath('userData'), PENDING_UPDATE_FILE_NAME);
}

function skippedUpdatePath(): string {
  return path.join(app.getPath('userData'), SKIPPED_UPDATE_FILE_NAME);
}

function appSettingsPath(): string {
  return path.join(app.getPath('userData'), SETTINGS_FILE_NAME);
}

function isAppSettings(value: unknown): value is AppSettings {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    (record.slicebugLoggingEnabled === undefined ||
      typeof record.slicebugLoggingEnabled === 'boolean') &&
    (record.cutterBackend === undefined ||
      record.cutterBackend === 'auto' ||
      record.cutterBackend === 'native' ||
      record.cutterBackend === 'native-xtra' ||
      record.cutterBackend === 'slicebug')
  );
}

async function readAppSettings(): Promise<AppSettings> {
  try {
    const content = await fs.readFile(appSettingsPath(), 'utf8');
    const parsed = JSON.parse(content) as unknown;
    return isAppSettings(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

async function writeAppSettings(settings: AppSettings): Promise<void> {
  await fs.mkdir(path.dirname(appSettingsPath()), { recursive: true });
  await fs.writeFile(appSettingsPath(), `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
}

async function loadAppSettings(): Promise<void> {
  const settings = await readAppSettings();
  slicebugLoggingEnabled = settings.slicebugLoggingEnabled === true;
  setSlicebugLoggingEnabled(slicebugLoggingEnabled);
}

async function setSlicebugLoggingPreference(enabled: boolean): Promise<void> {
  slicebugLoggingEnabled = enabled;
  setSlicebugLoggingEnabled(enabled);
  await writeAppSettings({ ...(await readAppSettings()), slicebugLoggingEnabled: enabled });
  Menu.setApplicationMenu(createAppMenu());
  logDiagnostics('info', '[KindCut settings] SliceBug logging changed', { enabled });
}

function isPendingUpdateState(value: unknown): value is PendingUpdateState {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.version === 'string' &&
    (record.status === 'ready' || record.status === 'installing') &&
    typeof record.createdAt === 'string' &&
    typeof record.updatedAt === 'string' &&
    (record.downloadedFile === undefined || typeof record.downloadedFile === 'string')
  );
}

function isSkippedUpdateState(value: unknown): value is SkippedUpdateState {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.version === 'string' && typeof record.skippedAt === 'string';
}

async function readPendingUpdate(): Promise<PendingUpdateState | null> {
  try {
    const content = await fs.readFile(pendingUpdatePath(), 'utf8');
    const parsed = JSON.parse(content) as unknown;
    return isPendingUpdateState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function readSkippedUpdate(): Promise<SkippedUpdateState | null> {
  try {
    const content = await fs.readFile(skippedUpdatePath(), 'utf8');
    const parsed = JSON.parse(content) as unknown;
    return isSkippedUpdateState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function writePendingUpdate(
  version: string,
  status: PendingUpdateState['status'],
  downloadedFile?: string | null,
): Promise<void> {
  const existing = await readPendingUpdate();
  const now = new Date().toISOString();
  const next: PendingUpdateState = {
    version,
    status,
    createdAt: existing?.version === version ? existing.createdAt : now,
    updatedAt: now,
    downloadedFile:
      downloadedFile ?? (existing?.version === version ? existing.downloadedFile : undefined),
  };
  await fs.mkdir(path.dirname(pendingUpdatePath()), { recursive: true });
  await fs.writeFile(pendingUpdatePath(), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
}

async function writeSkippedUpdate(version: string): Promise<void> {
  const next: SkippedUpdateState = {
    version,
    skippedAt: new Date().toISOString(),
  };
  await fs.mkdir(path.dirname(skippedUpdatePath()), { recursive: true });
  await fs.writeFile(skippedUpdatePath(), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
}

async function clearPendingUpdate(): Promise<void> {
  await fs.rm(pendingUpdatePath(), { force: true });
}

async function clearSkippedUpdate(): Promise<void> {
  await fs.rm(skippedUpdatePath(), { force: true });
}

async function clearStaleSkippedUpdate(): Promise<SkippedUpdateState | null> {
  const skippedUpdate = await readSkippedUpdate();
  if (!skippedUpdate) {
    return null;
  }
  if (isVersionAtLeast(app.getVersion(), skippedUpdate.version)) {
    logUpdaterEvent('Clearing stale skipped update because installed version caught up', {
      skippedUpdate,
    });
    await clearSkippedUpdate();
    return null;
  }
  return skippedUpdate;
}

async function shouldSuppressAutomaticUpdate(
  version: string,
  interactive: boolean,
): Promise<boolean> {
  const skippedUpdate = await clearStaleSkippedUpdate();
  return shouldSuppressSkippedUpdate({ availableVersion: version, interactive, skippedUpdate });
}

async function fileExists(filePath: string | null | undefined): Promise<boolean> {
  if (!filePath) {
    return false;
  }
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function getMacAppBundlePath(): string {
  return path.resolve(path.dirname(process.execPath), '..', '..');
}

function buildMacUpdateInstallScript(): string {
  return [
    '#!/bin/bash',
    'set -euo pipefail',
    '',
    'APP_PATH="$1"',
    'ZIP_PATH="$2"',
    'APP_PID="$3"',
    'LOG_PATH="$4"',
    'APP_NAME="$(basename "$APP_PATH")"',
    'BACKUP_PATH="${APP_PATH}.kindcut-update-backup"',
    'TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/kindcut-update.XXXXXX")"',
    '',
    'exec >> "$LOG_PATH" 2>&1',
    'echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Installing KindCut update"',
    'echo "App: $APP_PATH"',
    'echo "Zip: $ZIP_PATH"',
    '',
    'cleanup() {',
    '  rm -rf "$TMP_DIR"',
    '}',
    'trap cleanup EXIT',
    '',
    'for _ in $(seq 1 120); do',
    '  if ! kill -0 "$APP_PID" 2>/dev/null; then',
    '    break',
    '  fi',
    '  sleep 0.5',
    'done',
    '',
    'ditto -x -k "$ZIP_PATH" "$TMP_DIR"',
    'NEW_APP="$(find "$TMP_DIR" -maxdepth 3 -name "$APP_NAME" -type d -print -quit)"',
    'if [ -z "$NEW_APP" ]; then',
    '  echo "Could not find $APP_NAME inside update zip"',
    '  exit 1',
    'fi',
    '',
    'rm -rf "$BACKUP_PATH"',
    'mv "$APP_PATH" "$BACKUP_PATH"',
    'if ! ditto "$NEW_APP" "$APP_PATH"; then',
    '  echo "Copy failed; restoring previous app"',
    '  rm -rf "$APP_PATH"',
    '  mv "$BACKUP_PATH" "$APP_PATH"',
    '  open "$APP_PATH"',
    '  exit 1',
    'fi',
    '',
    'rm -rf "$BACKUP_PATH"',
    'xattr -dr com.apple.quarantine "$APP_PATH" 2>/dev/null || true',
    'open "$APP_PATH"',
    'echo "Install complete"',
    '',
  ].join('\n');
}

async function runMacUpdateInstaller(downloadedFile: string): Promise<void> {
  const appBundlePath = getMacAppBundlePath();
  const logPath = path.join(app.getPath('userData'), 'updater-install.log');
  const scriptPath = path.join(app.getPath('temp'), `kindcut-update-${Date.now()}.sh`);
  await fs.writeFile(scriptPath, buildMacUpdateInstallScript(), { encoding: 'utf8', mode: 0o700 });
  const child = spawn(
    '/bin/bash',
    [scriptPath, appBundlePath, downloadedFile, String(process.pid), logPath],
    {
      detached: true,
      stdio: 'ignore',
    },
  );
  child.unref();
  app.quit();
}

function pickDownloadedUpdateFile(downloadedFiles: string[]): string | null {
  return (
    downloadedFiles.find(
      (file) => file.endsWith('.zip') || file.endsWith('.dmg') || file.endsWith('.exe'),
    ) ??
    downloadedFiles[0] ??
    null
  );
}

function publishUpdateState(next: Partial<UpdateRendererState>): UpdateRendererState {
  updateRendererState = {
    ...updateRendererState,
    ...next,
    currentVersion: app.getVersion(),
  };
  logDiagnostics('info', '[KindCut updater] State changed', updateRendererState);
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('updater:state', updateRendererState);
  }
  return updateRendererState;
}

function logUpdaterEvent(message: string, details: Record<string, unknown> = {}): void {
  logDiagnostics('info', `[KindCut updater] ${message}`, {
    ...details,
    version: app.getVersion(),
    platform: process.platform,
    updateCacheDir: path.join(app.getPath('userData'), 'pending'),
    pendingUpdatePath: pendingUpdatePath(),
    skippedUpdatePath: skippedUpdatePath(),
  });
}

function clearWindowProgress(): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.setProgressBar(-1);
  }
}

function setWindowProgress(progress: number): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.setProgressBar(progress);
  }
}

function configureUpdates(mainWindow: BrowserWindow): void {
  const allowDevUpdateCheck = process.env.KINDCUT_ENABLE_DEV_AUTO_UPDATE === '1';
  if (
    process.env.KINDCUT_DISABLE_AUTO_UPDATE === '1' ||
    (!app.isPackaged && !allowDevUpdateCheck) ||
    (isDevelopment && !allowDevUpdateCheck)
  ) {
    return;
  }

  const updateFeedUrl = process.env.KINDCUT_UPDATE_URL?.trim();
  if (updateFeedUrl) {
    autoUpdater.setFeedURL({ provider: 'generic', url: updateFeedUrl });
  }
  if (allowDevUpdateCheck) {
    autoUpdater.forceDevUpdateConfig = true;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.autoRunAppAfterInstall = true;
  autoUpdater.logger = console;

  if (!updateEventsConfigured) {
    updateEventsConfigured = true;
    autoUpdater.on('error', (error) => {
      logDiagnostics('error', '[KindCut updater] Update error', {
        name: error.name,
        message: error.message,
        stack: error.stack,
      });
      installingUpdate = false;
      clearWindowProgress();
      publishUpdateState({
        status: 'failed',
        visible: updateRendererState.manual,
        message: 'KindCut could not update right now.',
        detail: error.message,
      });
    });
    autoUpdater.on('checking-for-update', () => {
      logUpdaterEvent('Checking for update');
    });
    autoUpdater.on('update-available', (info) => {
      logUpdaterEvent('Update available', { updateInfo: info });
    });
    autoUpdater.on('update-not-available', (info) => {
      logUpdaterEvent('Update not available', { updateInfo: info });
    });
    autoUpdater.on('download-progress', (progress) => {
      const percent = Math.max(0, Math.min(100, progress.percent || 0));
      setWindowProgress(percent / 100);
      publishUpdateState({
        status: 'downloading',
        visible: updateRendererState.visible,
        progress: {
          percent,
          transferred: progress.transferred,
          total: progress.total,
          bytesPerSecond: progress.bytesPerSecond,
        },
      });
    });
    autoUpdater.on('update-downloaded', (event) => {
      logUpdaterEvent('Update downloaded', {
        updateInfo: event,
        downloadedFile: availableDownloadedFile,
      });
      clearWindowProgress();
    });
  }

  void startUpdateFlow(mainWindow);
}

async function startUpdateFlow(mainWindow: BrowserWindow): Promise<void> {
  const pendingUpdate = await readPendingUpdate();
  if (pendingUpdate && isVersionAtLeast(app.getVersion(), pendingUpdate.version)) {
    logUpdaterEvent('Clearing stale pending update because installed version caught up', {
      pendingUpdate,
    });
    await clearPendingUpdate();
    await checkForUpdates({ interactive: false, sourceWindow: mainWindow });
    return;
  }
  if (pendingUpdate?.status === 'ready') {
    await installPendingUpdateOnStartup(mainWindow, pendingUpdate);
    return;
  }
  if (pendingUpdate?.status === 'installing') {
    publishUpdateState({
      status: 'installing',
      visible: true,
      manual: false,
      version: pendingUpdate.version,
      downloadedFile: pendingUpdate.downloadedFile,
      message: `KindCut ${pendingUpdate.version} is installing.`,
      detail: 'If this keeps showing, use Check for Updates from the menu to retry.',
    });
    return;
  }

  await checkForUpdates({ interactive: false, sourceWindow: mainWindow });
}

async function installPendingUpdateOnStartup(
  window: BrowserWindow,
  pendingUpdate: PendingUpdateState,
): Promise<void> {
  installingUpdate = true;
  setWindowProgress(2);
  publishUpdateState({
    status: 'installing',
    visible: true,
    manual: false,
    version: pendingUpdate.version,
    downloadedFile: pendingUpdate.downloadedFile,
    message: `KindCut ${pendingUpdate.version} is installing.`,
    detail: 'The app will restart to complete the update.',
  });

  try {
    await installPreparedUpdate(pendingUpdate.version, pendingUpdate.downloadedFile);
  } catch (error) {
    logDiagnostics('error', '[KindCut updater] Failed to install pending update', {
      error: error instanceof Error ? error.message : String(error),
      pendingUpdate,
    });
    installingUpdate = false;
    await writePendingUpdate(pendingUpdate.version, 'ready', pendingUpdate.downloadedFile);
    clearWindowProgress();
    publishUpdateState({
      status: 'ready',
      visible: true,
      manual: true,
      version: pendingUpdate.version,
      downloadedFile: pendingUpdate.downloadedFile,
      message: `KindCut ${pendingUpdate.version} is ready.`,
      detail: 'Restart KindCut to try installing the update again.',
    });
  }
}

async function downloadUpdateFileForVersion(
  version: string,
  existingFile?: string | null,
): Promise<string | null> {
  // macOS installs via runMacUpdateInstaller(), which only needs the downloaded
  // file path, so a previously downloaded file is enough. On Windows, electron-
  // updater's quitAndInstall() requires the in-memory download state that only
  // checkForUpdates()+downloadUpdate() establishes. A fresh process (installing a
  // pending update after a restart) has none, which otherwise fails with
  // "No update filepath provided, can't quit and install". So on Windows always
  // run the updater flow; downloadUpdate() reuses the cached file and does not
  // re-download.
  if (process.platform === 'darwin' && (await fileExists(existingFile))) {
    return existingFile ?? null;
  }

  const result = await autoUpdater.checkForUpdates();
  const updateInfo = result?.updateInfo;
  if (!result?.isUpdateAvailable || !updateInfo || updateInfo.version !== version) {
    logUpdaterEvent('Requested update version is no longer available', {
      requestedVersion: version,
      updateInfo,
    });
    await clearPendingUpdate();
    return null;
  }

  const downloadedFiles = await autoUpdater.downloadUpdate();
  const downloadedFile = pickDownloadedUpdateFile(downloadedFiles);
  availableDownloadedFile = downloadedFile;
  logUpdaterEvent('Downloaded update for version', { version, downloadedFile, downloadedFiles });
  return downloadedFile;
}

async function installPreparedUpdate(
  version: string,
  downloadedFile?: string | null,
): Promise<void> {
  const updateFile = await downloadUpdateFileForVersion(version, downloadedFile);
  if (!updateFile) {
    installingUpdate = false;
    return;
  }

  installingUpdate = true;
  await writePendingUpdate(version, 'installing', updateFile);
  for (const window of BrowserWindow.getAllWindows()) {
    closeAllowedWindows.add(window);
  }
  clearWindowProgress();
  publishUpdateState({
    status: 'installing',
    visible: true,
    manual: true,
    version,
    downloadedFile: updateFile,
    message: `KindCut ${version} is installing.`,
    detail: 'KindCut will close and restart to complete the update.',
  });
  logUpdaterEvent('Installing prepared update', {
    version,
    downloadedFile: updateFile,
    processPlatform: process.platform,
  });

  if (process.platform === 'darwin') {
    await runMacUpdateInstaller(updateFile);
    return;
  }

  autoUpdater.quitAndInstall(false, true);
}

async function checkForUpdates({
  interactive,
  sourceWindow,
}: {
  interactive: boolean;
  sourceWindow?: BrowserWindow | null;
}): Promise<void> {
  if (updateCheckInProgress || (installingUpdate && !interactive)) {
    if (interactive) {
      publishUpdateState({
        status: updateCheckInProgress ? 'checking' : 'installing',
        visible: true,
        manual: true,
        message: updateCheckInProgress
          ? 'KindCut is already checking for an update.'
          : 'KindCut is already preparing an update.',
      });
    }
    return;
  }

  updateCheckInProgress = true;
  const window = sourceWindow ?? getPreferredWindow();
  publishUpdateState({
    status: 'checking',
    visible: interactive,
    manual: interactive,
    message: 'Checking for updates...',
    progress: undefined,
  });

  try {
    await clearStaleSkippedUpdate();

    const pendingUpdate = await readPendingUpdate();
    if (pendingUpdate && !installingUpdate) {
      availableUpdateVersion = pendingUpdate.version;
      availableDownloadedFile = pendingUpdate.downloadedFile ?? null;
      publishUpdateState({
        status: 'ready',
        visible: true,
        manual: interactive,
        version: pendingUpdate.version,
        downloadedFile: pendingUpdate.downloadedFile,
        message: `KindCut ${pendingUpdate.version} is ready.`,
        detail: 'Restart KindCut to complete the update.',
      });
      return;
    }

    const result = await autoUpdater.checkForUpdates();
    const updateInfo = result?.updateInfo;
    if (!result?.isUpdateAvailable || !updateInfo) {
      publishUpdateState({
        status: 'not-available',
        visible: interactive,
        manual: interactive,
        message: 'KindCut is up to date.',
        detail: `You are running KindCut ${app.getVersion()}.`,
      });
      return;
    }

    availableUpdateVersion = updateInfo.version;
    availableDownloadedFile = null;

    if (await shouldSuppressAutomaticUpdate(updateInfo.version, interactive)) {
      logUpdaterEvent('Suppressing skipped update for automatic check', {
        version: updateInfo.version,
      });
      publishUpdateState({
        status: 'idle',
        visible: false,
        manual: false,
        version: updateInfo.version,
        message: undefined,
        detail: undefined,
        progress: undefined,
      });
      return;
    }

    const projectState = window ? await requestProjectState(window) : null;
    if (!projectState) {
      publishUpdateState({
        status: 'available',
        visible: interactive,
        manual: interactive,
        version: updateInfo.version,
        message: `KindCut ${updateInfo.version} is available.`,
        detail:
          'KindCut could not confirm whether a project is open. Return to the welcome screen before installing.',
      });
      return;
    }

    if (projectState.hasOpenProject || projectState.hasUnsavedChanges) {
      publishUpdateState({
        status: 'available',
        visible: interactive,
        manual: interactive,
        version: updateInfo.version,
        message: `KindCut ${updateInfo.version} is available.`,
        detail: projectState.hasUnsavedChanges
          ? 'Save or close your current project, then return to the welcome screen before installing.'
          : 'Close your current project and return to the welcome screen before installing.',
      });
      return;
    }

    publishUpdateState({
      status: 'available',
      visible: true,
      manual: interactive,
      version: updateInfo.version,
      message: `KindCut ${updateInfo.version} is available.`,
      detail: 'Download it now or let it continue in the background.',
    });
  } catch (error) {
    clearWindowProgress();
    logDiagnostics('error', '[KindCut updater] Could not check for updates', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      interactive,
    });
    publishUpdateState({
      status: 'failed',
      visible: interactive,
      manual: interactive,
      message: 'KindCut could not check for updates right now.',
      detail: error instanceof Error ? error.message : 'Please try again later.',
    });
  } finally {
    updateCheckInProgress = false;
  }
}

function checkForUpdatesFromMenu(): void {
  void checkForUpdates({ interactive: true, sourceWindow: getPreferredWindow() });
}

async function downloadAvailableUpdate({
  background,
}: {
  background: boolean;
}): Promise<UpdateRendererState> {
  const version = availableUpdateVersion ?? updateRendererState.version;
  if (!version) {
    return publishUpdateState({
      status: 'failed',
      visible: true,
      manual: true,
      message: 'No update is ready to download.',
      detail: 'Check for updates again.',
    });
  }

  publishUpdateState({
    status: 'downloading',
    visible: !background,
    manual: true,
    version,
    message: `Downloading KindCut ${version}...`,
    detail: background ? 'The update will continue downloading in the background.' : undefined,
    progress: { percent: 0 },
  });

  try {
    const downloadedFile = await downloadUpdateFileForVersion(version, availableDownloadedFile);
    clearWindowProgress();
    if (!downloadedFile) {
      return publishUpdateState({
        status: 'failed',
        visible: true,
        manual: true,
        version,
        message: 'KindCut could not download the update.',
        detail: 'Check for updates again.',
      });
    }
    availableDownloadedFile = downloadedFile;
    await writePendingUpdate(version, 'ready', downloadedFile);
    return publishUpdateState({
      status: 'ready',
      visible: true,
      manual: true,
      version,
      downloadedFile,
      progress: { percent: 100 },
      message: `KindCut ${version} is ready.`,
      detail: 'Restart KindCut to complete the update.',
    });
  } catch (error) {
    clearWindowProgress();
    logDiagnostics('error', '[KindCut updater] Could not download update', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      version,
    });
    return publishUpdateState({
      status: 'failed',
      visible: true,
      manual: true,
      version,
      message: 'KindCut could not download the update.',
      detail: error instanceof Error ? error.message : 'Please try again later.',
    });
  }
}

async function installReadyUpdate(): Promise<UpdateRendererState> {
  const pendingUpdate = await readPendingUpdate();
  const version = pendingUpdate?.version ?? updateRendererState.version ?? availableUpdateVersion;
  if (!version) {
    return publishUpdateState({
      status: 'failed',
      visible: true,
      manual: true,
      message: 'No downloaded update is ready.',
      detail: 'Download the update first.',
    });
  }
  await installPreparedUpdate(version, pendingUpdate?.downloadedFile ?? availableDownloadedFile);
  return updateRendererState;
}

function dismissUpdateModal(): UpdateRendererState {
  return publishUpdateState({ visible: false, manual: false });
}

async function skipAvailableUpdate(): Promise<UpdateRendererState> {
  const version = updateRendererState.version ?? availableUpdateVersion;
  if (!version) {
    return publishUpdateState({
      status: 'failed',
      visible: true,
      manual: true,
      message: 'No update is ready to skip.',
      detail: 'Check for updates again.',
    });
  }

  await writeSkippedUpdate(version);
  availableUpdateVersion = null;
  availableDownloadedFile = null;
  logUpdaterEvent('Skipped update version', { version });
  return publishUpdateState({
    status: 'idle',
    visible: false,
    manual: false,
    version,
    message: undefined,
    detail: undefined,
    progress: undefined,
    downloadedFile: undefined,
  });
}

async function openLogsFolder(): Promise<void> {
  const logsDir = getDiagnosticsLogsDir();
  if (!logsDir) {
    await showMessage(getPreferredWindow(), {
      type: 'warning',
      title: 'KindCut Logs',
      message: 'The logs folder is not ready yet.',
      buttons: ['OK'],
    });
    return;
  }

  await fs.mkdir(logsDir, { recursive: true });
  logDiagnostics('info', '[KindCut diagnostics] Opening logs folder', { logsDir });
  const result = await shell.openPath(logsDir);
  if (result) {
    await showMessage(getPreferredWindow(), {
      type: 'warning',
      title: 'KindCut Logs',
      message: 'KindCut could not open the logs folder.',
      detail: result,
      buttons: ['OK'],
    });
  }
}

function createSlicebugLoggingMenuItem(): MenuItemConstructorOptions {
  return {
    label: 'Enable SliceBug Logging',
    type: 'checkbox',
    checked: slicebugLoggingEnabled,
    click: (menuItem) => {
      void setSlicebugLoggingPreference(Boolean(menuItem.checked));
    },
  };
}

function createProjectMenu(): MenuItemConstructorOptions {
  return {
    label: 'Project',
    submenu: [
      {
        label: 'New Project',
        accelerator: 'CmdOrCtrl+N',
        click: () => sendRendererAction('new-project'),
      },
      {
        label: 'Open Project...',
        accelerator: 'CmdOrCtrl+O',
        click: () => sendRendererAction('open-project'),
      },
      {
        label: 'Save Project',
        accelerator: 'CmdOrCtrl+S',
        click: () => sendRendererAction('save-project'),
      },
      {
        label: 'Save Project As...',
        accelerator: 'Shift+CmdOrCtrl+S',
        click: () => sendRendererAction('save-project-as'),
      },
      { type: 'separator' },
      { label: 'Example Project', click: () => sendRendererAction('example-project') },
    ],
  };
}

function createEditMenu(): MenuItemConstructorOptions {
  return {
    label: 'Edit',
    submenu: [
      // registerAccelerator: false — let the renderer handle these via keydown events so
      // the isEditableKeyboardTarget check can suppress them when a text field is focused.
      {
        label: 'Undo',
        accelerator: 'CmdOrCtrl+Z',
        registerAccelerator: false,
        click: () => sendRendererAction('edit-undo'),
      },
      {
        label: 'Redo',
        accelerator: process.platform === 'darwin' ? 'Shift+Cmd+Z' : 'Ctrl+Y',
        registerAccelerator: false,
        click: () => sendRendererAction('edit-redo'),
      },
      { type: 'separator' },
      {
        label: 'Cut',
        accelerator: 'CmdOrCtrl+X',
        registerAccelerator: false,
        click: () => sendRendererAction('edit-cut'),
      },
      {
        label: 'Copy',
        accelerator: 'CmdOrCtrl+C',
        registerAccelerator: false,
        click: () => sendRendererAction('edit-copy'),
      },
      {
        label: 'Paste',
        accelerator: 'CmdOrCtrl+V',
        registerAccelerator: false,
        click: () => sendRendererAction('edit-paste'),
      },
      { type: 'separator' },
      {
        label: 'Select All',
        accelerator: 'CmdOrCtrl+A',
        registerAccelerator: false,
        click: () => sendRendererAction('edit-select-all'),
      },
      {
        label: 'Delete',
        accelerator: 'Backspace',
        registerAccelerator: false,
        click: () => sendRendererAction('edit-delete'),
      },
    ],
  };
}

function createAppMenu(): ReturnType<typeof Menu.buildFromTemplate> {
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin'
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { label: 'Check for Updates...', click: checkForUpdatesFromMenu },
              { label: 'Open Logs Folder', click: () => void openLogsFolder() },
              createSlicebugLoggingMenuItem(),
              { type: 'separator' },
              { role: 'quit' },
            ],
          } satisfies MenuItemConstructorOptions,
        ]
      : []),
    createProjectMenu(),
    createEditMenu(),
    {
      label: 'View',
      submenu: [
        { label: 'Fullscreen', role: 'togglefullscreen' },
        {
          label: 'Toggle Debug Windows',
          accelerator: 'Alt+CmdOrCtrl+I',
          click: toggleFocusedWindowDevTools,
        },
        { type: 'separator' },
        { role: 'reload' },
      ],
    },
    {
      label: 'Settings',
      submenu: [
        {
          label: 'Language',
          submenu: [
            {
              label: 'Nederlands',
              type: 'radio',
              checked: true,
              click: () => sendRendererAction('set-language', 'nl'),
            },
            {
              label: 'English',
              type: 'radio',
              click: () => sendRendererAction('set-language', 'en'),
            },
          ],
        },
      ],
    },
    ...(process.platform === 'darwin'
      ? []
      : [
          {
            role: 'help',
            submenu: [
              { label: 'Check for Updates...', click: checkForUpdatesFromMenu },
              { label: 'Open Logs Folder', click: () => void openLogsFolder() },
              createSlicebugLoggingMenuItem(),
              { type: 'separator' },
              { label: 'About KindCut', click: showAboutDialog },
            ],
          } satisfies MenuItemConstructorOptions,
        ]),
  ];

  return Menu.buildFromTemplate(template);
}

function requestWorkspaceEditState(window: BrowserWindow): Promise<WorkspaceEditState | null> {
  const requestId = `edit-state-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      ipcMain.removeListener('workspace-edit-state:response', handleResponse);
      resolve(null);
    }, EDIT_STATE_REQUEST_TIMEOUT_MS);

    function handleResponse(
      event: IpcMainEvent,
      payload: { requestId?: string; state?: WorkspaceEditState },
    ) {
      if (event.sender !== window.webContents || payload.requestId !== requestId) {
        return;
      }
      clearTimeout(timeout);
      ipcMain.removeListener('workspace-edit-state:response', handleResponse);
      resolve(payload.state ?? null);
    }

    ipcMain.on('workspace-edit-state:response', handleResponse);
    window.webContents.send('workspace-edit-state:request', requestId);
  });
}

function requestProjectState(window: BrowserWindow): Promise<ProjectState | null> {
  const requestId = `project-state-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      ipcMain.removeListener('project-state:response', handleResponse);
      resolve(null);
    }, PROJECT_STATE_REQUEST_TIMEOUT_MS);

    function handleResponse(
      event: IpcMainEvent,
      payload: { requestId?: string; state?: ProjectState },
    ) {
      if (event.sender !== window.webContents || payload.requestId !== requestId) {
        return;
      }
      clearTimeout(timeout);
      ipcMain.removeListener('project-state:response', handleResponse);
      resolve(payload.state ?? null);
    }

    ipcMain.on('project-state:response', handleResponse);
    window.webContents.send('project-state:request', requestId);
  });
}

async function showContextMenu(window: BrowserWindow): Promise<void> {
  const editState = await requestWorkspaceEditState(window);
  if (!editState?.isWorkspaceContextTarget) {
    return;
  }

  const hasSelection = editState.selectedObjectCount > 0;
  const hasObjects = editState.objectCount > 0;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Cut',
      accelerator: 'CmdOrCtrl+X',
      enabled: hasSelection,
      click: () => sendRendererAction('edit-cut'),
    },
    {
      label: 'Copy',
      accelerator: 'CmdOrCtrl+C',
      enabled: hasSelection,
      click: () => sendRendererAction('edit-copy'),
    },
    {
      label: 'Paste',
      accelerator: 'CmdOrCtrl+V',
      enabled: editState.hasInternalClipboard,
      click: () => sendRendererAction('edit-paste'),
    },
    {
      label: 'Delete',
      accelerator: 'Backspace',
      enabled: hasSelection,
      click: () => sendRendererAction('edit-delete'),
    },
    { type: 'separator' },
    { label: 'Group', enabled: editState.canGroup, click: () => sendRendererAction('edit-group') },
    {
      label: 'Ungroup',
      enabled: editState.canUngroup,
      click: () => sendRendererAction('edit-ungroup'),
    },
    { type: 'separator' },
    {
      label: 'Bring to Front',
      enabled: editState.canReorder,
      click: () => sendRendererAction('edit-bring-to-front'),
    },
    {
      label: 'Bring Forward',
      enabled: editState.canReorder,
      click: () => sendRendererAction('edit-bring-forward'),
    },
    {
      label: 'Send Backward',
      enabled: editState.canReorder,
      click: () => sendRendererAction('edit-send-backward'),
    },
    {
      label: 'Send to Back',
      enabled: editState.canReorder,
      click: () => sendRendererAction('edit-send-to-back'),
    },
    { type: 'separator' },
    {
      label: 'Flip Horizontal',
      enabled: hasSelection,
      click: () => sendRendererAction('edit-flip-x'),
    },
    {
      label: 'Flip Vertical',
      enabled: hasSelection,
      click: () => sendRendererAction('edit-flip-y'),
    },
    { type: 'separator' },
    {
      label: 'Select All',
      accelerator: 'CmdOrCtrl+A',
      enabled: hasObjects,
      click: () => sendRendererAction('edit-select-all'),
    },
    { type: 'separator' },
    { label: 'Check for Updates...', click: checkForUpdatesFromMenu },
    { label: 'Open Logs Folder', click: () => void openLogsFolder() },
    createSlicebugLoggingMenuItem(),
  ]);
  contextMenu.popup({ window });
}

async function createMainWindow(): Promise<BrowserWindow> {
  const preloadPath = path.join(__dirname, 'preload.js');
  const mainWindow = new BrowserWindow(createMainWindowOptions({ preloadPath }));
  mainWindow.webContents.on('did-start-navigation', () => nativeInlineIntents.clear());
  mainWindow.webContents.on('render-process-gone', () => nativeInlineIntents.clear());

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('context-menu', (_, params) => {
    if (params.isEditable) {
      const { editFlags } = params;
      const hasSelection = params.selectionText.length > 0;
      const inputMenu = Menu.buildFromTemplate([
        {
          label: 'Cut',
          enabled: hasSelection && editFlags.canCut,
          click: () => mainWindow.webContents.cut(),
        },
        {
          label: 'Copy',
          enabled: hasSelection && editFlags.canCopy,
          click: () => mainWindow.webContents.copy(),
        },
        {
          label: 'Paste',
          enabled: editFlags.canPaste,
          click: () => mainWindow.webContents.paste(),
        },
        { type: 'separator' },
        {
          label: 'Select All',
          enabled: editFlags.canSelectAll,
          click: () => mainWindow.webContents.selectAll(),
        },
      ]);
      inputMenu.popup({ window: mainWindow });
    }
    // The workspace context menu is shown explicitly on right-click *release* (via the
    // "workspace:show-context-menu" IPC) so a right-drag can pan without popping a menu.
  });

  mainWindow.on('close', (event) => {
    if (installingUpdate || closeAllowedWindows.has(mainWindow)) {
      return;
    }
    event.preventDefault();
    mainWindow.webContents.send('app:action', { action: 'close-window' });
  });

  const rendererEntry = resolveRendererEntry({
    appRoot: path.resolve(__dirname, '..'),
    viteDevServerUrl: process.env.VITE_DEV_SERVER_URL,
  });

  if (rendererEntry.type === 'url') {
    await mainWindow.loadURL(rendererEntry.value);
  } else {
    await mainWindow.loadFile(rendererEntry.value);
  }

  return mainWindow;
}

app.setName('KindCut');
configureAboutPanel();
Menu.setApplicationMenu(createAppMenu());

ipcMain.handle('workspace:show-context-menu', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) void showContextMenu(win);
});
ipcMain.handle(
  'project:save',
  async (_event, input: ProjectSaveInput): Promise<ProjectFileResult> => saveProjectFile(input),
);
ipcMain.handle('project:open', async (): Promise<ProjectFileResult> => openProjectFile());
ipcMain.handle('project:open-path', async (_event, filePath: string): Promise<ProjectFileResult> =>
  openProjectFileAtPath(filePath),
);
ipcMain.handle('app:close-confirmed', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) {
    return;
  }
  closeAllowedWindows.add(win);
  win.close();
});
ipcMain.handle('updater:get-state', () => updateRendererState);
ipcMain.handle('updater:check', async (event) => {
  await checkForUpdates({
    interactive: true,
    sourceWindow: BrowserWindow.fromWebContents(event.sender),
  });
  return updateRendererState;
});
ipcMain.handle('updater:download', async (_event, input?: { background?: boolean }) =>
  downloadAvailableUpdate({ background: Boolean(input?.background) }),
);
ipcMain.handle('updater:install', async () => installReadyUpdate());
ipcMain.handle('updater:dismiss', () => dismissUpdateModal());
ipcMain.handle('updater:skip', async () => skipAvailableUpdate());
function trustedCutterSender(e: IpcMainInvokeEvent): boolean {
  const entry = resolveRendererEntry({
    appRoot: path.resolve(__dirname, '..'),
    viteDevServerUrl: process.env.VITE_DEV_SERVER_URL,
  });
  return (
    !e.sender.isDestroyed() &&
    BrowserWindow.fromWebContents(e.sender) !== null &&
    e.senderFrame === e.sender.mainFrame &&
    Boolean(e.senderFrame && isTrustedJoyUrl(e.senderFrame.url, entry))
  );
}
function requireCutterSender(e: IpcMainInvokeEvent): void {
  if (!trustedCutterSender(e))
    throw new Error('Cutter operations require the trusted main-frame renderer.');
}
function xtraMaterials() {
  return materialImporter(
    defaultDesignSpaceProfilePathCandidates(),
    slicebugConfigRoot(),
    app.getPath('userData'),
  );
}
ipcMain.handle('xtra-materials:scan', async (event) => {
  requireCutterSender(event);
  return xtraMaterials().scan();
});
ipcMain.handle('xtra-materials:saved', async (event) => {
  requireCutterSender(event);
  try {
    return await xtraMaterials().saved();
  } catch {
    throw Error('Cannot read saved Xtra catalogues.');
  }
});
ipcMain.handle('xtra-materials:import', async (event, id: string) => {
  requireCutterSender(event);
  try {
    return await xtraMaterials().save(id);
  } catch {
    throw Error('Cannot import this Xtra catalogue. Scan again.');
  }
});
ipcMain.handle('cutter:save-joy-xtra-profile', async (event, text: unknown) => {
  requireCutterSender(event);
  const profile = typeof text === 'string' ? loadJoyXtraDiagnosticProfile(text) : null;
  if (!profile) throw new Error('Invalid Joy Xtra diagnostic profile.');
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) return null;
  const answer = await dialog.showSaveDialog(window, {
    defaultPath: 'kindcut-joy-xtra-diagnostic.json',
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (answer.canceled || !answer.filePath || !trustedCutterSender(event)) return null;
  await fs.writeFile(answer.filePath, `${JSON.stringify(profile, null, 2)}\n`, {
    flag: 'wx',
    mode: 0o600,
  });
  return answer.filePath;
});
ipcMain.handle('xtra:alignment', async (event, action, slot, mode, value) => {
  requireCutterSender(event);
  const storage = alignment(app.getPath('userData'));
  try {
    if (action === 'read') return await storage.read(slot, mode);
    if (action === 'save') return await storage.save(slot, mode, value);
  } catch {
    throw Error('Cannot access Xtra preview alignment.');
  }
  throw Error('Invalid action');
});
ipcMain.handle('cutter:read-joy-xtra', async (event, operation: unknown, selector?: unknown) => {
  requireCutterSender(event);
  if (
    operation !== 'firmware' &&
    operation !== 'status' &&
    operation !== 'encrypted-session' &&
    operation !== 'test-session'
  )
    throw Error('Invalid diagnostic.');
  const report = (result: string, fields: Record<string, number | boolean | string> = {}) => ({
    operation,
    result,
    kindCut: app.getVersion(),
    macOS: process.platform === 'darwin' ? process.getSystemVersion() : null,
    ...fields,
  });
  if (process.platform !== 'darwin') return report('macos-only');
  if (operation === 'encrypted-session') {
    const args = ['--xtra-preflight'];
    if (selector !== undefined) {
      if (typeof selector !== 'number' || !Number.isFinite(selector))
        return report('invalid-selector');
      args.push(String(selector));
    }
    const runtime = app.isPackaged
      ? path.join(process.resourcesPath, 'joy', 'kindcut-joy-runtime')
      : path.resolve(
          app.getAppPath(),
          '../../packages/joy-runtime/dist/kindcut-joy-runtime/kindcut-joy-runtime',
        );
    try {
      const output = await new Promise<string>((resolve, reject) => {
        execFile(runtime, args, { timeout: 8000, maxBuffer: 1024 }, (err, stdout) =>
          err ? reject(err) : resolve(stdout),
        );
      });
      return report(offlineResult(JSON.parse(output)), {
        hardwareAccess: false,
        provisioned: false,
        machine: 19,
      });
    } catch {
      return report('runtime-failed');
    }
  }
  if (xtraReading || legacyOwnsCutter() || nativeJoyService?.ownsHardware)
    return report('cutter-busy');
  xtraReading = true;
  try {
    if (operation === 'test-session') {
      const service = (xtraDiagnostic = createNativeJoyService());
      const result = await testXtraSession(
        service,
        async () => {
          const answer = await showMessage(BrowserWindow.fromWebContents(event.sender), {
            type: 'question',
            message: 'Test the Joy Xtra encrypted connection?',
            detail:
              'Close Design Space and other cutter tools. Remove the mat and blade. This allows Bluetooth access and a reset of the encrypted session on one paired Joy Xtra. KindCut will read status and disconnect without motion or cutting.',
            buttons: ['Connect and reset session', 'Cancel'],
            defaultId: 1,
            cancelId: 1,
          });
          return (
            answer.response === 0 &&
            trustedCutterSender(event) &&
            (await checkForBlockingCutterProcesses()).ok
          );
        },
        pairedJoyFamily,
        () => trustedCutterSender(event) && !legacyOwnsCutter() && !nativeJoyService?.ownsHardware,
      );
      return report(result);
    }
    const approval = await showMessage(BrowserWindow.fromWebContents(event.sender), {
      type: 'question',
      message: `Read Joy Xtra ${operation}?`,
      detail:
        'Close Design Space and other cutter tools. Leave the mat and blade out. This checks one paired Joy Xtra without sending any motion commands.',
      buttons: ['Read', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
    });
    if (approval.response !== 0 || !trustedCutterSender(event)) return report('cancelled');
    if (
      !(await checkForBlockingCutterProcesses()).ok ||
      legacyOwnsCutter() ||
      nativeJoyService?.ownsHardware
    )
      return report('cutter-busy');
    if (!trustedCutterSender(event)) return report('cancelled');
    const runtime = app.isPackaged
      ? path.join(process.resourcesPath, 'joy', 'kindcut-joy-runtime')
      : path.resolve(
          app.getAppPath(),
          '../../packages/joy-runtime/dist/kindcut-joy-runtime/kindcut-joy-runtime',
        );
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        runtime,
        ['--joy-xtra-read', operation],
        { timeout: 30000, maxBuffer: 4096 },
        (error, output) =>
          error ? reject(new Error('Diagnostic runtime failed')) : resolve(output),
      );
    });
    const output = JSON.parse(stdout);
    if (
      ![
        'reply-unverified',
        'invalid-reply',
        'timeout',
        'exchange-failed',
        'discovery-failed',
        'not-paired',
        'multiple-devices',
        'device-busy',
        'connection-failed',
      ].includes(output?.result)
    )
      return report('runtime-failed');
    const fields: Record<string, number | boolean | string> = {};
    for (const key of ['receivedBytes', 'component_i32', 'component_u32'])
      if (Number.isSafeInteger(output[key])) fields[key] = output[key];
    if (operation === 'firmware' && output.result === 'reply-unverified') {
      if (output.firmwareFormat === 'legacy6' || output.firmwareFormat === 'extended')
        fields.firmwareFormat = output.firmwareFormat;
      if (typeof output.firmwareSelector === 'number' && Number.isFinite(output.firmwareSelector))
        fields.firmwareSelector = output.firmwareSelector;
      if (typeof output.archivedSelectorMatch === 'boolean')
        fields.archivedSelectorMatch = output.archivedSelectorMatch;
    }
    return report(output.result, fields);
  } catch {
    return report('runtime-failed');
  } finally {
    xtraDiagnostic?.dispose();
    xtraDiagnostic = null;
    xtraReading = false;
  }
});
async function pairedJoyFamily(): Promise<{ family: Family; target?: string }> {
  if (process.platform !== 'darwin') return { family: 'none' };
  const folder = app.isPackaged
    ? path.join(process.resourcesPath, 'joy')
    : path.resolve(app.getAppPath(), '../../packages/joy-runtime/dist/kindcut-joy-runtime');
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile(
      path.join(folder, '_internal/bluetooth/joy_rfcomm'),
      ['--joy-family'],
      { timeout: 8000, maxBuffer: 65536 },
      (error, output) =>
        error
          ? reject(Error('Could not check paired Joy devices. Choose a backend in Settings.'))
          : resolve(output),
    );
  });
  const result = JSON.parse(stdout);
  if (result?.ok !== true) throw Error('Paired device check failed.');
  const family = pairedFamily(result.devices);
  return {
    family,
    target:
      family === 'xtra' || family === 'joy'
        ? result.devices.find((d: { paired: boolean }) => d.paired === true).address.toUpperCase()
        : undefined,
  };
}
async function fallbackProfile(model: 'joy' | 'xtra') {
  try {
    const setup = getSlicebugSetupStatus();
    const file = setup.profileMaterialSettingsPaths[0];
    if (
      !setup.bootstrapped ||
      setup.machineProfileCount !== 1 ||
      setup.profileNames[0] !== 'default' ||
      !file ||
      (await fs.stat(file)).size > 8388608
    )
      return null;
    return onlyModelMaterials(
      JSON.parse(await fs.readFile(file, 'utf8')),
      model === 'joy' ? 12 : 19,
    )
      ? file
      : null;
  } catch {
    return null;
  }
}
ipcMain.handle('cutter:paired-family', async (event) => {
  requireCutterSender(event);
  return (await pairedJoyFamily()).family;
});
ipcMain.handle('cutter:matching-fallback', async (event, model) => {
  requireCutterSender(event);
  return (model === 'joy' || model === 'xtra') && Boolean(await fallbackProfile(model));
});
ipcMain.handle('cutter:get-backend', async (event) => {
  requireCutterSender(event);
  return (await readAppSettings()).cutterBackend ?? 'auto';
});
ipcMain.handle('cutter:set-backend', async (event, value: unknown) => {
  requireCutterSender(event);
  if (value !== 'auto' && value !== 'native' && value !== 'native-xtra' && value !== 'slicebug')
    throw new Error('Invalid cutter backend preference.');
  await writeAppSettings({ ...(await readAppSettings()), cutterBackend: value });
  return value;
});
ipcMain.handle('slicebug:get-status', async () => getSlicebugStatus());
ipcMain.handle('slicebug:get-setup-status', async () => getSlicebugSetupStatus());
ipcMain.handle(
  'slicebug:bootstrap',
  async (_event, input?: { designSpacePath?: string; designSpaceProfilePath?: string }) =>
    bootstrapSlicebug(input),
);
ipcMain.handle(
  'slicebug:generate-sample-plan',
  async (_event, choices?: { materialId?: number; matPreset?: string }) =>
    generateSampleSlicebugPlan(choices),
);
const fallbackPlans = new Map<string, { model: 'joy' | 'xtra'; identity: string }>();
async function checkedProfile(model: 'joy' | 'xtra') {
  const profile = await fallbackProfile(model);
  const { family, target } = await pairedJoyFamily();
  if (!profile || family !== model || !target)
    throw Error('Check the paired cutter and the default SliceBug profile before making.');
  return JSON.stringify([profile, target]);
}
ipcMain.handle(
  'slicebug:create-plan',
  async (event, input: SvgPlanInput, model?: 'joy' | 'xtra') => {
    requireCutterSender(event);
    const profile = model ? await checkedProfile(model) : null;
    const plan = await generateSvgSlicebugPlan(input);
    if (plan.ok && plan.outputPlanPath) {
      if (profile && model) fallbackPlans.set(plan.outputPlanPath, { model, identity: profile });
      else fallbackPlans.delete(plan.outputPlanPath);
    }
    return plan;
  },
);
ipcMain.handle(
  'slicebug:start-cut-session',
  async (_event, planPath: string): Promise<CutSessionSnapshot> => {
    requireCutterSender(_event);
    return acquireCutterEntry({
      acquire: () => {
        if (
          xtraReading ||
          legacyCutterStarting ||
          (activeCutSession &&
            !['finished', 'stopped', 'blocked'].includes(activeCutSession.getSnapshot().status))
        )
          return false;
        legacyCutterStarting = true;
        return true;
      },
      release: () => {
        legacyCutterStarting = false;
      },
      readBackend: async () => (await readAppSettings()).cutterBackend ?? 'auto',
      nativeOwnsHardware: () => Boolean(nativeJoyService?.ownsHardware),
      confirmFallback: async () => {
        const choice = await dialog.showMessageBox({
          type: 'warning',
          buttons: ['Cancel', 'Use SliceBug for this cut'],
          defaultId: 0,
          cancelId: 0,
          title: 'Native cutting is not ready',
          message: fallbackPlans.has(planPath)
            ? 'Native unavailable. Use SliceBug for this job? Verify the target cutter before continuing.'
            : 'Use SliceBug for this cutter?',
          detail:
            'Explicitly confirm SliceBug before the cut session starts. No automatic fallback will occur.',
        });
        return choice.response === 1;
      },
      confirmDisconnect: async () => {
        const choice = await dialog.showMessageBox({
          type: 'warning',
          buttons: ['Cancel', 'Disconnect and continue'],
          defaultId: 0,
          cancelId: 0,
          title: 'Native session connected',
          message: 'Disconnect the experimental native session before using SliceBug?',
          detail: 'The session will be disconnected before the legacy cut starts.',
        });
        return choice.response === 1;
      },
      disconnectNative: async () => {
        await nativeJoyService?.disconnect();
      },
      start: async () => {
        const expected = fallbackPlans.get(planPath);
        if (
          expected &&
          (((await readAppSettings()).cutterBackend ?? 'auto') !== 'auto' ||
            (await checkedProfile(expected.model)) !== expected.identity)
        )
          throw Error('Cutter or backend changed. Reopen Make.');
        const blocker = await checkForBlockingCutterProcesses();
        if (!blocker.ok) {
          activeCutSession = null;
          return {
            id: `cut-blocked-${Date.now()}`,
            status: 'blocked',
            action: {
              kind: 'error',
              code: 'error.blockingProcesses',
              title: 'Close Design Space',
              message: blocker.message,
              requiresContinue: false,
              canStop: false,
              tone: 'error',
            },
            transcript: blocker.message,
            command: '',
            args: [],
            planPath,
          };
        }

        const status = await getSlicebugStatus();
        const executable = status.executable ?? 'slicebug';
        activeCutSession = new SlicebugCutSession({
          id: `cut-${Date.now()}`,
          executable,
          planPath,
          smokeMode:
            process.env.CRICUT_COMPANION_SMOKE_SLICEBUG === '1' ||
            process.env.CRICUT_COMPANION_SMOKE_PLAN === '1' ||
            process.env.CRICUT_COMPANION_SMOKE_CUT === '1' ||
            process.env.NODE_ENV === 'test',
        });
        return activeCutSession.start();
      },
    });
  },
);
ipcMain.handle(
  'slicebug:get-cut-session',
  async (): Promise<CutSessionSnapshot | null> => activeCutSession?.getSnapshot() ?? null,
);
ipcMain.handle(
  'slicebug:continue-cut-session',
  async (): Promise<CutSessionSnapshot | null> => activeCutSession?.continue() ?? null,
);
ipcMain.handle(
  'slicebug:stop-cut-session',
  async (): Promise<CutSessionSnapshot | null> => activeCutSession?.stop() ?? null,
);

// ── Image library ─────────────────────────────────────────────────────────────

type LibraryImageMeta = { name: string; path: string; isAi: boolean; svg: string };

function getLibraryDir(): string {
  return path.join(app.getPath('documents'), 'KindCut', 'images');
}

async function ensureLibraryDir(): Promise<void> {
  await fs.mkdir(getLibraryDir(), { recursive: true });
}

function sanitizeFileName(name: string): string {
  // Keep accented and non-Latin letters (song titles, Dutch prompts); drop everything else risky in file names.
  return (
    name
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}\-_\s]/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60) || `image-${Date.now()}`
  );
}

function displayNameFromLibraryFileName(file: string): string {
  const baseName = file.toLowerCase().endsWith('.ai.svg') ? file.slice(0, -7) : file.slice(0, -4);
  return baseName.replace(/-/g, ' ');
}

async function findAvailableLibraryPath(
  requestedName: string,
  ext: '.svg' | '.ai.svg',
  currentPath?: string,
): Promise<{ displayName: string; filePath: string }> {
  await ensureLibraryDir();
  const trimmed = requestedName.trim() || 'image';
  let suffix = 1;

  while (true) {
    const displayName = suffix === 1 ? trimmed : `${trimmed} ${suffix}`;
    const safeName = sanitizeFileName(displayName);
    const filePath = path.join(getLibraryDir(), `${safeName}${ext}`);
    const normalPath = path.join(getLibraryDir(), `${safeName}.svg`);
    const aiPath = path.join(getLibraryDir(), `${safeName}.ai.svg`);
    const candidatePaths = [normalPath, aiPath].filter(
      (candidate) => !currentPath || path.resolve(candidate) !== path.resolve(currentPath),
    );
    if (
      candidatePaths.length < 2 &&
      currentPath &&
      path.resolve(filePath) === path.resolve(currentPath)
    ) {
      return { displayName, filePath };
    }
    const hasDisplayNameCollision = (
      await Promise.all(candidatePaths.map((candidate) => fileExists(candidate)))
    ).some(Boolean);
    if (!hasDisplayNameCollision) {
      return { displayName, filePath };
    }
    suffix += 1;
  }
}

ipcMain.handle('library:list', async (): Promise<LibraryImageMeta[]> => {
  await ensureLibraryDir();
  const dir = getLibraryDir();
  const files = await fs.readdir(dir);
  const svgFiles = files.filter((f) => f.toLowerCase().endsWith('.svg')).sort();
  const items = await Promise.all(
    svgFiles.map(async (file) => {
      const filePath = path.join(dir, file);
      const svg = await fs.readFile(filePath, 'utf8');
      const isAi = file.toLowerCase().endsWith('.ai.svg');
      const displayName = displayNameFromLibraryFileName(file);
      return { name: displayName, path: filePath, isAi, svg };
    }),
  );
  return items;
});

ipcMain.handle(
  'library:save',
  async (_event, input: { name: string; svg: string; isAi: boolean }): Promise<string> => {
    await ensureLibraryDir();
    const ext = input.isAi ? '.ai.svg' : '.svg';
    const { filePath } = await findAvailableLibraryPath(input.name, ext);
    await fs.writeFile(filePath, input.svg, 'utf8');
    return filePath;
  },
);

ipcMain.handle(
  'library:rename',
  async (_event, input: { filePath: string; name: string }): Promise<LibraryImageMeta> => {
    await ensureLibraryDir();
    const currentPath = path.resolve(input.filePath);
    const libraryDir = path.resolve(getLibraryDir());
    if (!currentPath.startsWith(`${libraryDir}${path.sep}`)) {
      throw new Error('That image is outside the KindCut image library.');
    }

    const currentFileName = path.basename(currentPath);
    const isAi = currentFileName.toLowerCase().endsWith('.ai.svg');
    const ext = isAi ? '.ai.svg' : '.svg';
    const { displayName, filePath } = await findAvailableLibraryPath(input.name, ext, currentPath);
    if (path.resolve(filePath) !== currentPath) {
      await fs.rename(currentPath, filePath);
    }
    const svg = await fs.readFile(filePath, 'utf8');
    return { name: displayName, path: filePath, isAi, svg };
  },
);

ipcMain.handle('library:delete', async (_event, filePath: string): Promise<void> => {
  await fs.unlink(filePath);
});

// ── Spotify codes ─────────────────────────────────────────────────────────────

type SpotifyCodeMeta = { name: string; path: string; svg: string; uri: string | null };

// Kept in their own subfolder so they don't crowd the image library.
function getSpotifyCodeDir(): string {
  return path.join(getLibraryDir(), 'spotify');
}

function spotifyLookupOptions(): SpotifyLookupOptions {
  return { userAgent: `KindCut/${app.getVersion()} (+https://github.com/desm-it/KindCut)` };
}

function logSpotifyLookupError(action: string): (error: unknown) => void {
  return (error) => {
    logDiagnostics(
      'warn',
      `[Spotify] ${action} failed`,
      error instanceof Error ? error.message : error,
    );
  };
}

async function listSpotifyCodes(): Promise<SpotifyCodeMeta[]> {
  const dir = getSpotifyCodeDir();
  await fs.mkdir(dir, { recursive: true });
  const files = (await fs.readdir(dir)).filter((file) => file.toLowerCase().endsWith('.svg'));
  const items = await Promise.all(
    files.map(async (file) => {
      const filePath = path.join(dir, file);
      const svg = await fs.readFile(filePath, 'utf8');
      const info = readSpotifyCodeSvgInfo(svg);
      return {
        name: info.label ?? displayNameFromLibraryFileName(file),
        path: filePath,
        svg,
        uri: info.uri,
      };
    }),
  );
  return items.sort((a, b) => a.name.localeCompare(b.name));
}

async function findAvailableSpotifyCodePath(name: string): Promise<string> {
  let suffix = 1;
  while (true) {
    const safeName = sanitizeFileName(suffix === 1 ? name : `${name} ${suffix}`);
    const filePath = path.join(getSpotifyCodeDir(), `${safeName}.svg`);
    if (!(await fileExists(filePath))) {
      return filePath;
    }
    suffix += 1;
  }
}

ipcMain.handle(
  'spotify:search',
  async (_event, query: string): Promise<SpotifyLookupResult<SpotifySearchResult[]>> =>
    runSpotifyLookup(
      () => searchSpotifySongs(query, spotifyLookupOptions()),
      logSpotifyLookupError('Search'),
    ),
);

ipcMain.handle('spotify:list', async (): Promise<SpotifyCodeMeta[]> => listSpotifyCodes());

ipcMain.handle(
  'spotify:create',
  async (_event, request: SpotifyCodeRequest): Promise<SpotifyLookupResult<SpotifyCodeMeta>> =>
    runSpotifyLookup(async () => {
      const options = spotifyLookupOptions();
      const entity = await resolveSpotifyEntity(request, options);
      // Re-adding a song reuses its saved code instead of piling up numbered copies.
      const existing = (await listSpotifyCodes()).find((code) => code.uri === entity.uri);
      if (existing) {
        return existing;
      }
      const svg = await fetchSpotifyCodeSvg(entity, options);
      const filePath = await findAvailableSpotifyCodePath(
        spotifyCodeDisplayName(entity.title, entity.artist),
      );
      await fs.writeFile(filePath, svg, 'utf8');
      logDiagnostics('info', '[Spotify] Saved code', { uri: entity.uri, filePath });
      return {
        name: spotifyCodeDisplayName(entity.title, entity.artist),
        path: filePath,
        svg,
        uri: entity.uri,
      };
    }, logSpotifyLookupError('Create code')),
);

ipcMain.handle('spotify:delete', async (_event, filePath: string): Promise<void> => {
  const target = path.resolve(filePath);
  if (!target.startsWith(`${path.resolve(getSpotifyCodeDir())}${path.sep}`)) {
    throw new Error('That file is outside the KindCut Spotify code folder.');
  }
  await fs.unlink(target);
});

ipcMain.handle('system:fonts', async (): Promise<string[]> => {
  try {
    // app.getSystemFonts() available in Electron 26+
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fonts = await (app as any).getSystemFonts?.();
    return Array.isArray(fonts) ? fonts : [];
  } catch {
    return [];
  }
});

// ── AI silhouette: DALL-E 3 → PNG → Potrace → SVG ────────────────────────────

function buildGptImagePrompt(subject: string, complexity: number): string {
  // SUBJECT FIRST — GPT Image weights the start of the prompt most heavily.
  // All 3 levels: filled solid shapes only — no line-art, no drawn outlines.
  // Potrace traces boundaries of filled dark regions on white.

  // IMPORTANT for all levels: the subject string IS the complete design brief.
  // Any examples or part names in the instructions are NOT design suggestions — do not
  // add animals, objects or details that are not explicitly mentioned in the subject.
  const onlySubject = `Draw ONLY "${subject}" — do not add cats, dogs, or any other subject not mentioned.`;

  if (complexity === 1) {
    return `${subject}. ${onlySubject} A single solid filled black silhouette on pure white. One completely filled shape with no internal details, no sub-shapes. Like a shadow or paper punch cut-out. One shape, 100% black filled, pure white background.`;
  }

  if (complexity === 2) {
    return `${subject}. ${onlySubject} A flat cut-file design on pure white background. Made of 4 to 6 separate solid filled black shapes representing distinct parts of the ${subject}. Every shape must have a visible white gap between it and its neighbours — the gap must be at least as thick as a bold pen stroke, clearly visible, never hair-thin. No shapes touching or overlapping. Each shape is its own solid black island with white space around it. No interior holes inside any shape. Every shape 100% solid black. Pure white background.`;
  }

  return `${subject}. ${onlySubject} A detailed rubber stamp design on pure white background. One single solid black connected shape with rich recognisable detail of the ${subject}. All features are defined by notches, bumps and curves in the outer boundary — making it immediately recognisable. No holes or cut-outs inside the shape. No floating islands. One highly detailed connected black piece on white. Think linocut print: lots of visible detail, fully one piece.`;
}

function clampTraceNumber(value: number, min: number, max: number): number {
  const finiteValue = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finiteValue));
}

function mapRasterTraceOptions(options?: RasterTraceOptions | null): RasterTraceBackendOptions {
  const threshold = Math.round(clampTraceNumber(options?.threshold ?? 128, 0, 255));
  const detail = Math.round(clampTraceNumber(options?.detail ?? 45, 0, 100));
  const detailRatio = detail / 100;
  return {
    threshold,
    turdSize: Math.round(260 - detailRatio * 245),
    optTolerance: Number((0.36 - detailRatio * 0.28).toFixed(2)),
    invert: Boolean(options?.invert),
  };
}

async function preprocessToBlackWhite(
  pngBuffer: Buffer,
  options?: RasterTraceOptions,
): Promise<Buffer> {
  // Convert colour images to true black/white so the threshold slider stays predictable.
  const traceOptions = mapRasterTraceOptions(options);
  const image = await Jimp.read(pngBuffer);

  const { data, width, height } = image.bitmap;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (width * y + x) * 4;
      const alpha = data[index + 3] ?? 255;
      let value = 255;
      if (alpha >= 16) {
        const red = data[index] ?? 255;
        const green = data[index + 1] ?? 255;
        const blue = data[index + 2] ?? 255;
        value = Math.round(0.299 * red + 0.587 * green + 0.114 * blue);
        if (traceOptions.invert) {
          value = 255 - value;
        }
        value = value <= traceOptions.threshold ? 0 : 255;
      }
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }

  return image.getBufferAsync(Jimp.MIME_PNG);
}

function traceWithPotrace(buffer: Buffer, options?: RasterTraceOptions): Promise<string> {
  const traceOptions = mapRasterTraceOptions(options);
  return new Promise((resolve, reject) => {
    potrace.trace(
      buffer,
      {
        threshold: 128, // image is already B&W from Jimp, simple 50% threshold
        turdSize: traceOptions.turdSize, // remove JPEG/PNG noise blobs
        optCurve: true,
        optTolerance: traceOptions.optTolerance,
        color: '#000000',
        background: 'transparent',
      },
      (err, svg) => {
        if (err) reject(err);
        else resolve(svg);
      },
    );
  });
}

async function traceRasterBase64ToSvg(
  base64: string,
  options?: RasterTraceOptions,
): Promise<string> {
  const rawBuffer = Buffer.from(base64, 'base64');
  const bwBuffer = await preprocessToBlackWhite(rawBuffer, options);
  return traceWithPotrace(bwBuffer, options);
}

// Split into separate handlers so the renderer can show step-by-step progress

ipcMain.handle(
  'ai:dalle-generate-png',
  async (
    _event,
    input: {
      prompt: string;
      complexity: number;
      language: string;
      apiKey: string;
      imageModel?: string;
    },
  ): Promise<string> => {
    const { prompt, complexity, apiKey, imageModel = 'gpt-image-2.5-flare' } = input;
    if (!apiKey.trim()) throw new Error('No OpenAI API key configured.');

    const imagePrompt = buildGptImagePrompt(prompt.trim(), complexity);

    const requestBody = {
      model: imageModel, // gpt-image-1 / 1.5 / 2 / 2.5-flare / 2.5-sunburst
      prompt: imagePrompt,
      n: 1,
      size: '1024x1024',
      // high = cleanest edges for Jimp threshold + Potrace tracing. The 2.5 models also offer
      // xhigh/max, but extra detail only turns into noise and tiny islands in a traced silhouette.
      quality: 'high',
    };

    const imgResponse = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(requestBody),
    });

    if (!imgResponse.ok) {
      let msg = `GPT Image error ${imgResponse.status}`;
      try {
        const err = (await imgResponse.json()) as { error?: { message?: string } };
        if (err?.error?.message) msg = err.error.message;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }

    const imgData = (await imgResponse.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = imgData.data?.[0];

    // gpt-image-1 returns b64_json directly; dall-e-3 with response_format=b64_json also does
    if (item?.b64_json) return item.b64_json;

    // Fallback: fetch URL if returned
    if (item?.url) {
      const urlRes = await fetch(item.url);
      const arrayBuf = await urlRes.arrayBuffer();
      return Buffer.from(arrayBuf).toString('base64');
    }

    throw new Error('Image generation returned no image data.');
  },
);

ipcMain.handle('ai:trace-png-to-svg', async (_event, pngBase64: string): Promise<string> => {
  return traceRasterBase64ToSvg(pngBase64);
});

ipcMain.handle(
  'image:trace-raster-to-svg',
  async (
    _event,
    input: {
      base64: string;
      fileName?: string;
      mimeType?: string;
      traceOptions?: RasterTraceOptions;
    },
  ): Promise<string> => {
    const traceOptions = mapRasterTraceOptions(input.traceOptions);
    logDiagnostics('info', '[KindCut image import] Tracing local raster image', {
      fileName: input.fileName,
      mimeType: input.mimeType,
      byteLength: Buffer.byteLength(input.base64, 'base64'),
      traceOptions,
    });
    return traceRasterBase64ToSvg(input.base64, input.traceOptions);
  },
);

app.whenReady().then(async () => {
  configureDiagnosticsLog(path.join(app.getPath('userData'), 'logs'));
  await loadAppSettings();
  const joyRendererEntry = resolveRendererEntry({
    appRoot: path.resolve(__dirname, '..'),
    viteDevServerUrl: process.env.VITE_DEV_SERVER_URL,
  });
  ipcMain.on('native-joy:trusted-click', (event, action: unknown) => {
    if (!trustedNativeSender(event) || !event.senderFrame) return;
    if (action === null) {
      nativeInlineIntents.revoke(event.senderFrame);
      return;
    }
    if (isNativeIntent(action))
      nativeInlineIntents.record(event.senderFrame, action, nativeIntentBinding(action));
  });
  registerNativeJoyIpc({
    diagnostics: {
      prepare: (height) => getNativeJoyLoadingJournal().prepare(height),
      restore: async () =>
        getNativeJoyService().ownsHardware
          ? null
          : getNativeJoyLoadingJournal().restoreTerminalState(),
      record: (state) => getNativeJoyLoadingJournal().record(state as NativeJoyLoadingState),
      export: async () => {
        if (getNativeJoyService().getLoadingState().active)
          throw new Error('End loading before exporting diagnostics.');
        try {
          await getNativeJoyLoadingJournal().readLatest();
        } catch {
          throw new Error('No valid saved loading diagnostics are available yet.');
        }
        const answer = await dialog.showSaveDialog({
          title: 'Export loading diagnostics',
          defaultPath: 'KindCut-Joy-loading-diagnostics.json',
          filters: [{ name: 'KindCut loading diagnostics', extensions: ['json'] }],
        });
        if (answer.canceled || !answer.filePath) return { canceled: true };
        if (getNativeJoyService().getLoadingState().active)
          throw new Error('Loading started while diagnostic export was open.');
        try {
          await getNativeJoyLoadingJournal().exportTo(answer.filePath);
        } catch {
          throw new Error(
            'Loading diagnostics could not be exported. Check the destination and available disk space.',
          );
        }
        return { canceled: false };
      },
    },
    register: registerNativeUserHandler,
    isTrusted: (event) => {
      const e = event as IpcMainInvokeEvent;
      return (
        !e.sender.isDestroyed() &&
        BrowserWindow.fromWebContents(e.sender) !== null &&
        e.senderFrame === e.sender.mainFrame &&
        Boolean(e.senderFrame && isTrustedJoyUrl(e.senderFrame.url, joyRendererEntry))
      );
    },
    service: getNativeJoyService,
    listDevices: async () => {
      if (process.platform !== 'darwin') return [];
      const folder = app.isPackaged
        ? path.join(process.resourcesPath, 'joy')
        : path.resolve(app.getAppPath(), '../../packages/joy-runtime/dist/kindcut-joy-runtime');
      return discoverJoyDevices(path.join(folder, '_internal/bluetooth/joy_rfcomm'));
    },
    ensureDeviceSettings: async (currentAttempt) => {
      const native = getNativeJoyService(),
        generation = native.loadingApprovalContext(),
        deviceFingerprint = native.currentDeviceFingerprint,
        status = await native.getStatus();
      if (
        !deviceFingerprint ||
        !status.session ||
        status.session.firmwareSelector !== 8.164000001 ||
        status.session.fallbackUsed
      )
        throw Error('Connect a supported original Joy.');
      await ensureConnectedJoyCalibration(
        { generation, deviceFingerprint, firmwareSelector: status.session.firmwareSelector },
        {
          current: () => {
            try {
              return (
                currentAttempt() &&
                getNativeJoyService() === native &&
                native.loadingApprovalContext() === generation &&
                native.currentDeviceFingerprint === deviceFingerprint
              );
            } catch {
              return false;
            }
          },
          load: () => getJoyConfigurationService().exportLibrary(),
          read: () => native.captureCalibration(true, generation),
          save: (value) => getJoyConfigurationService().storeCalibration(value),
        },
      );
    },
    cutterBusy: () =>
      xtraReading ||
      legacyCutterStarting ||
      Boolean(
        activeCutSession &&
        !['finished', 'stopped', 'blocked'].includes(activeCutSession.getSnapshot().status),
      ),
    assertCurrent: (action) => {
      nativeInlineIntents.assertCurrent(action);
    },
    confirmImport: async () => {
      if (!safeStorage.isEncryptionAvailable())
        throw new Error('Keychain protection is unavailable. No provisioning will be saved.');
      const answer = await dialog.showMessageBox({
        type: 'question',
        title: 'Import native Joy material',
        message: 'Import material, settings and keys?',
        detail:
          'Choose an existing settings-cache JSON (settings8_raw) or a KindCut provisioning bundle. KindCut validates and protects imported material using macOS Keychain-backed storage. No Cricut helper, Design Space installation or login is required. Import does not operate the cutter.',
        buttons: ['Import', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
      });
      return answer.response === 0;
    },
    chooseCache: async () => {
      const answer = await dialog.showOpenDialog({
        title: 'Import material / settings / keys',
        defaultPath: path.join(app.getPath('home'), '.slicebug', 'keys.json'),
        properties: ['openFile'],
        filters: [{ name: 'Settings cache or KindCut provisioning bundle', extensions: ['json'] }],
      });
      return answer.canceled ? null : (answer.filePaths[0] ?? null);
    },

    confirmHardware: () => approveNativeMakeAction('connect'),
    confirmLoading: async (heightInches) => {
      const check = async () => {
        const blocker = await checkForBlockingCutterProcesses();
        if (!blocker.ok) {
          await dialog.showMessageBox({
            type: 'warning',
            title: 'Cutter is unavailable',
            message: blocker.message,
          });
          return false;
        }
        return true;
      };
      if (!(await check())) return false;
      const answer = await dialog.showMessageBox({
        type: 'warning',
        title: 'Load and align mat',
        message: `Experimental ${heightInches}-inch sensor-driven mat loading`,
        detail:
          'Confirm the entire BLADE HOUSING is removed and the front and back are clear. Leave the mat out until KindCut shows Insert mat now after sensor arming. The loading sequence requests the ready light, detects insertion, grips, measures and aligns the mat and carriage, then holds the session ready. Physical loading/alignment remains unverified. No job or cutting starts. End loading session releases ownership; it does not prove the mat is ejected or motion stopped. Cancel is not a guaranteed emergency stop.',
        buttons: ['Blade housing removed — run check', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
      });
      return answer.response === 0 && (await check());
    },
    confirmMat: async (action) => {
      const answer = await dialog.showMessageBox({
        type: 'warning',
        title: action === 'load' ? 'Load mat' : 'Unload mat',
        message:
          action === 'load'
            ? 'Guide the mat into the Joy rollers. Ready to load?'
            : 'Ready to release the mat?',
        detail:
          'The rollers may move. Keep fingers and loose objects clear. This sends only a mat-control command, not a cut. An acknowledgement does not verify physical mat presence.',
        buttons: [action === 'load' ? 'Load mat' : 'Unload mat', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
      });
      return answer.response === 0;
    },
  });
  registerNativeJoyConfigurationIpc({
    register: (name, handler) => ipcMain.handle(name, handler),
    isTrusted: (event) => {
      const e = event as IpcMainInvokeEvent;
      return (
        !e.sender.isDestroyed() &&
        BrowserWindow.fromWebContents(e.sender) !== null &&
        e.senderFrame === e.sender.mainFrame &&
        Boolean(e.senderFrame && isTrustedJoyUrl(e.senderFrame.url, joyRendererEntry))
      );
    },
    cutterBusy: () => legacyOwnsCutter() || getNativeJoyService().ownsJob,
    service: getJoyConfigurationService,
    native: getNativeJoyService,
    confirmRead: async () => {
      const check = async () => {
        const blocker = await checkForBlockingCutterProcesses();
        if (!blocker.ok) {
          await dialog.showMessageBox({ type: 'warning', message: blocker.message });
          return false;
        }
        return true;
      };
      if (!(await check())) return false;
      const answer = await dialog.showMessageBox({
        type: 'question',
        title: 'Read saved Joy calibration',
        message: 'Read the connected original Joy’s saved pressure table?',
        detail:
          'Reads sixteen stored pressure/count entries from the already initialized session. No mechanical calibration, pressure change, rollers/carriage movement, reset or job is requested. Remove all tools for this first experimental read. Saved data is bound to this Joy; physical calibration and material suitability remain unverified.',
        buttons: ['Read saved calibration', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
      });
      return answer.response === 0 && (await check());
    },
    readImport: async () => {
      const answer = await dialog.showOpenDialog({
        title: 'Import KindCut Joy profiles and calibration',
        properties: ['openFile'],
        filters: [{ name: 'KindCut configuration library', extensions: ['json'] }],
      });
      return answer.canceled || !answer.filePaths[0]
        ? null
        : await readConfigurationFile(answer.filePaths[0]);
    },
    writeExport: async (value) => {
      const answer = await dialog.showSaveDialog({
        title: 'Export KindCut Joy configuration library',
        defaultPath: 'kindcut-joy-profiles.json',
        filters: [{ name: 'KindCut configuration library', extensions: ['json'] }],
      });
      if (answer.canceled || !answer.filePath) return false;
      await exportConfigurationLibrary(answer.filePath, value);
      return true;
    },
  });
  registerNativeJoyJobIpc({
    register: registerNativeUserHandler,
    isTrusted: (event) => {
      const e = event as IpcMainInvokeEvent;
      return (
        !e.sender.isDestroyed() &&
        BrowserWindow.fromWebContents(e.sender) !== null &&
        e.senderFrame === e.sender.mainFrame &&
        Boolean(e.senderFrame && isTrustedJoyUrl(e.senderFrame.url, joyRendererEntry))
      );
    },
    service: getNativeJobService,
    restoreHistory: () =>
      getNativeJoyService().ownsHardware
        ? Promise.resolve(null)
        : getNativeJobJournal().restoreTerminalState(),
    recoveryInfo: () =>
      getNativeJoyService().ownsHardware
        ? Promise.resolve(null)
        : getNativeJobJournal().recoveryInfo(),
    canExport: () => !getNativeJoyService().ownsHardware && !legacyOwnsCutter(),
    export: async () => {
      await getNativeJobJournal().readLatest();
      const a = await dialog.showSaveDialog({
        title: 'Export native pen-job diagnostics',
        defaultPath: 'KindCut-native-pen-job-diagnostics.json',
        filters: [{ name: 'KindCut pen-job diagnostics', extensions: ['json'] }],
      });
      if (a.canceled || !a.filePath) return { canceled: true };
      if (getNativeJoyService().ownsHardware || legacyOwnsCutter())
        throw Error('Retire the cutter owner before export.');
      await getNativeJobJournal().exportTo(a.filePath);
      return { canceled: false };
    },
  });
  Menu.setApplicationMenu(createAppMenu());
  logDiagnostics('info', '[KindCut diagnostics] App started', {
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    isPackaged: app.isPackaged,
    execPath: process.execPath,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
    userDataPath: app.getPath('userData'),
    logFilePath: getDiagnosticsLogFilePath(),
    slicebugLoggingEnabled,
  });

  const mainWindow = await createMainWindow();
  configureUpdates(mainWindow);

  if (process.env.CRICUT_COMPANION_SMOKE_SLICEBUG === '1') {
    console.log(JSON.stringify({ slicebug: await getSlicebugStatus() }));
    app.quit();
    return;
  }

  if (process.env.CRICUT_COMPANION_SMOKE_PLAN === '1') {
    console.log(JSON.stringify({ plan: await generateSampleSlicebugPlan() }));
    app.quit();
    return;
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  app.quit();
});
app.on('will-quit', () => {
  nativeJobService?.dispose();
  xtraDiagnostic?.dispose();
  nativeJoyService?.dispose();
});

if (isDevelopment) {
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
}
