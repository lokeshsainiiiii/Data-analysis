import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  GOOGLE_DRIVE_SCOPES,
  SUPPORTED_DRIVE_MIME_TYPES,
} from '../config/googleDriveConfig';
import { MAX_FILE_SIZE_BYTES } from './fileParser';
import { ChartExportPayload } from '../types/insight';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Request ONLY the narrow drive.file scope. Never request drive.readonly or full Drive access.
for (const scope of GOOGLE_DRIVE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

// In-memory access token cache ONLY (never stored in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export class DriveAuthError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'DriveAuthError';
    this.code = code;
  }
}

function mapFriendlyAuthError(err: unknown): DriveAuthError {
  const code = (err as { code?: string })?.code || '';
  const msg = (err as { message?: string })?.message || '';

  if (code === 'auth/popup-blocked' || /popup.*blocked/i.test(msg)) {
    return new DriveAuthError(
      'popup-blocked',
      'Your browser blocked the Google sign-in popup. Please allow popups for this site and click "Sign in with Google" again.'
    );
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return new DriveAuthError(
      'popup-closed',
      'Sign-in was canceled before completion. Click "Sign in with Google" whenever you are ready.'
    );
  }
  if (
    code === 'auth/unauthorized-domain' ||
    code === 'auth/operation-not-allowed' ||
    /access_denied|permission|403/i.test(msg)
  ) {
    return new DriveAuthError(
      'permission-denied',
      'Permission to access Google Drive was denied or this domain is not authorized in your OAuth settings. Please grant permission for selected files and try again.'
    );
  }

  return new DriveAuthError(
    code || 'unknown',
    msg || 'Could not connect to Google Drive. Please try again.'
  );
}

export function initDriveAuth(
  onAuthSuccess: (user: User, token: string) => void,
  onAuthCleared: () => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthCleared();
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new DriveAuthError(
        'permission-denied',
        'Google sign-in succeeded, but no Drive access token was granted. Please approve file selection permission.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    if (err instanceof DriveAuthError) throw err;
    throw mapFriendlyAuthError(err);
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

export function getInMemoryDriveToken(): string | null {
  return cachedAccessToken;
}

// Dynamically load Google API script (https://apis.google.com/js/api.js) for Picker
let gapiPickerLoadedPromise: Promise<void> | null = null;

function ensureGooglePickerLoaded(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker only runs in the browser.'));
  }
  const win = window as unknown as {
    gapi?: {
      load: (api: string, cb: { callback: () => void; onerror?: () => void }) => void;
    };
    google?: { picker?: unknown };
  };

  if (win.google?.picker) {
    return Promise.resolve();
  }

  if (!gapiPickerLoadedPromise) {
    gapiPickerLoadedPromise = new Promise((resolve, reject) => {
      const loadPickerModule = () => {
        if (!win.gapi) {
          reject(new Error('Google API script loaded without gapi object.'));
          return;
        }
        win.gapi.load('picker', {
          callback: () => resolve(),
          onerror: () => reject(new Error('Failed to load Google Picker library.')),
        });
      };

      const existing = document.querySelector('script[src="https://apis.google.com/js/api.js"]');
      if (existing) {
        if (win.gapi) loadPickerModule();
        else existing.addEventListener('load', loadPickerModule, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://apis.google.com/js/api.js';
      script.async = true;
      script.defer = true;
      script.onload = loadPickerModule;
      script.onerror = () =>
        reject(new Error('Unable to load Google Picker script. Check your network connection.'));
      document.head.appendChild(script);
    });
  }

  return gapiPickerLoadedPromise;
}

export interface PickedDriveDoc {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
}

export async function openGoogleDrivePicker(
  accessToken: string
): Promise<PickedDriveDoc[]> {
  await ensureGooglePickerLoaded();

  const win = window as unknown as {
    google: {
      picker: {
        PickerBuilder: new () => {
          addView: (view: unknown) => unknown;
          enableFeature: (feature: unknown) => unknown;
          setOAuthToken: (token: string) => unknown;
          setOrigin: (origin: string) => unknown;
          setCallback: (cb: (data: PickerCallbackData) => void) => unknown;
          setTitle: (title: string) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
        DocsView: new (viewId?: unknown) => {
          setIncludeFolders: (inc: boolean) => unknown;
          setMimeTypes: (mimes: string) => unknown;
          setMode: (mode: unknown) => unknown;
        };
        ViewId: {
          DOCS: unknown;
          SPREADSHEETS: unknown;
        };
        Feature: {
          MULTISELECT_ENABLED: unknown;
        };
        Action: {
          PICKED: string;
          CANCEL: string;
        };
      };
    };
  };

  interface PickerCallbackData {
    action: string;
    docs?: PickedDriveDoc[];
  }

  return new Promise<PickedDriveDoc[]>((resolve, reject) => {
    try {
      const gp = win.google.picker;
      const pickerOrigin =
        window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
          ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
          : window.location.origin;

      const docsView = new gp.DocsView(gp.ViewId.DOCS);
      docsView.setMimeTypes(SUPPORTED_DRIVE_MIME_TYPES.join(','));

      const sheetsView = new gp.DocsView(gp.ViewId.SPREADSHEETS);

      const builder = new gp.PickerBuilder();
      builder.setTitle('Select CSV, Excel, or Google Sheets files');
      builder.addView(docsView);
      builder.addView(sheetsView);
      builder.enableFeature(gp.Feature.MULTISELECT_ENABLED);
      builder.setOAuthToken(accessToken);
      builder.setOrigin(pickerOrigin);
      builder.setCallback((data: PickerCallbackData) => {
        if (data.action === gp.Action.PICKED && data.docs && data.docs.length > 0) {
          resolve(data.docs);
        } else if (data.action === gp.Action.CANCEL) {
          resolve([]);
        }
      });

      const picker = builder.build();
      picker.setVisible(true);
    } catch (err) {
      reject(err);
    }
  });
}

export async function downloadPickedDriveFile(
  doc: PickedDriveDoc,
  accessToken: string
): Promise<File> {
  if (doc.sizeBytes && doc.sizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `File "${doc.name}" is ${(doc.sizeBytes / (1024 * 1024)).toFixed(1)} MB, which exceeds the 100 MB limit.`
    );
  }

  const isGoogleSheet = doc.mimeType === 'application/vnd.google-apps.spreadsheet';
  const exportMime =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const url = isGoogleSheet
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        doc.id
      )}/export?mimeType=${encodeURIComponent(exportMime)}`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        doc.id
      )}?alt=media`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new DriveAuthError(
      'permission-denied',
      `Access denied when downloading "${doc.name}". Your session may have expired or permission was declined—please sign in with Google again.`
    );
  }

  if (!res.ok) {
    throw new Error(
      `Failed to download "${doc.name}" from Google Drive (HTTP ${res.status}).`
    );
  }

  const blob = await res.blob();
  if (blob.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `Downloaded file "${doc.name}" exceeds the 100 MB browser limit.`
    );
  }

  let fileName = doc.name;
  if (isGoogleSheet && !/\.(xlsx|xls|csv)$/i.test(fileName)) {
    fileName = `${fileName}.xlsx`;
  }

  return new File([blob], fileName, {
    type: isGoogleSheet ? exportMime : doc.mimeType || blob.type,
  });
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportChartDataToGoogleSheet(
  payload: ChartExportPayload,
  accessToken: string
): Promise<{ id: string; webViewLink: string }> {
  const csvLines = [
    payload.headers.map(escapeCsvCell).join(','),
    ...payload.rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csvBody = csvLines.join('\r\n');

  const metadata = {
    name: `${payload.title} (InsightAI Verified)`,
    mimeType: 'application/vnd.google-apps.spreadsheet',
  };

  const boundary = `insightai_boundary_${Date.now()}`;
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/csv; charset=UTF-8',
    '',
    csvBody,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new DriveAuthError(
      'permission-denied',
      'Google Drive session expired or file creation permission was declined. Please sign in with Google again.'
    );
  }

  if (!res.ok) {
    throw new Error(`Failed to create Google Sheet (HTTP ${res.status}).`);
  }

  const created = (await res.json()) as { id?: string; webViewLink?: string };
  if (!created.id) {
    throw new Error('Google Drive did not return a spreadsheet ID.');
  }

  return {
    id: created.id,
    webViewLink:
      created.webViewLink || `https://docs.google.com/spreadsheets/d/${created.id}/edit`,
  };
}

