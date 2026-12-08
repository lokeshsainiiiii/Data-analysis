/**
 * Google Drive & Google Picker Configuration for InsightAI
 *
 * SETUP INSTRUCTIONS (if self-hosting outside AI Studio):
 * 1. Open Google Cloud Console -> https://console.cloud.google.com/
 * 2. Create or select a project, then go to "APIs & Services -> Library" and enable:
 *    - Google Drive API
 *    - Google Picker API
 * 3. Configure the OAuth Consent Screen ("APIs & Services -> OAuth consent screen"):
 *    - Choose External (or Internal for Workspace).
 *    - Add ONLY the narrow non-sensitive/restricted scope:
 *      https://www.googleapis.com/auth/drive.file
 *    - Never add drive.readonly or full drive scope.
 * 4. Create Credentials ("APIs & Services -> Credentials"):
 *    - OAuth 2.0 Client ID (Web application): add your app origin
 *      (e.g., http://localhost:3000 and your production domain) to Authorized JavaScript origins.
 *    - API Key (restrict to Google Picker API and your HTTP referrer domains).
 * 5. Either set VITE_GOOGLE_OAUTH_CLIENT_ID & VITE_GOOGLE_PICKER_API_KEY in .env,
 *    or replace the placeholders below. In AI Studio, provisioned credentials
 *    in firebase-applet-config.json are picked up automatically.
 */

import firebaseConfig from '../../firebase-applet-config.json';

// Strict least-privilege scope: ONLY files explicitly picked by the user.
// Never request drive.readonly or full https://www.googleapis.com/auth/drive.
export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const GOOGLE_PICKER_PLACEHOLDERS = {
  OAUTH_CLIENT_ID: 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com',
  API_KEY: 'YOUR_GOOGLE_PICKER_API_KEY',
} as const;

export const GOOGLE_DRIVE_CONFIG = {
  oauthClientId:
    import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID ||
    firebaseConfig.oAuthClientId ||
    GOOGLE_PICKER_PLACEHOLDERS.OAUTH_CLIENT_ID,
  apiKey:
    import.meta.env.VITE_GOOGLE_PICKER_API_KEY ||
    firebaseConfig.apiKey ||
    GOOGLE_PICKER_PLACEHOLDERS.API_KEY,
  scopes: GOOGLE_DRIVE_SCOPES,
};

export const SUPPORTED_DRIVE_MIME_TYPES = [
  'text/csv',
  'text/tab-separated-values',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.google-apps.spreadsheet',
];
