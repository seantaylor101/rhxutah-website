// Minimal Google Drive client (no googleapis dependency — just fetch) used to
// move job/warranty photos off the app's small Render disk.
//
// Auth is a normal "Sign in with Google" OAuth flow done once by the owner
// from Settings → Google Drive. The resulting refresh token is stored in the
// settings table, so nothing secret beyond the OAuth client id/secret has to
// live in Render's env vars. Scope is drive.file: the app can only see files
// and folders it created itself, never the rest of the Drive.
import { db } from "./db.js";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";

const ROOT_FOLDER_NAME = "Lead Hammer Photos";

function getSetting(key) {
  return db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key)?.value || "";
}
function setSetting(key, value) {
  if (value === null || value === undefined || value === "") {
    db.prepare(`DELETE FROM settings WHERE key = ?`).run(key);
  } else {
    db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(
      key,
      String(value)
    );
  }
}

export function driveClientConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function driveConnected() {
  return driveClientConfigured() && !!getSetting("driveRefreshToken");
}

export function driveAccount() {
  return getSetting("driveAccount");
}

export function redirectUriFor(req) {
  return process.env.GOOGLE_REDIRECT_URI || `${req.protocol}://${req.get("host")}/api/drive/callback`;
}

export function authUrl(redirectUri, state) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: DRIVE_SCOPE,
    access_type: "offline",
    // forces Google to hand back a refresh token even if this account
    // connected before (it only sends one on first consent otherwise)
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

let cachedToken = null; // { token, expiresAt }

export async function finishConnect(code, redirectUri) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.refresh_token) {
    throw new Error(data.error_description || data.error || "Google didn't return a refresh token");
  }
  setSetting("driveRefreshToken", data.refresh_token);
  cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };

  // a different account means a different Drive — the old folder ids are
  // meaningless there, so let them be re-created
  const about = await driveFetch(`${API}/about?fields=user(emailAddress)`).then((r) => r.json());
  const email = about?.user?.emailAddress || "";
  if (email !== getSetting("driveAccount")) clearFolderIds();
  setSetting("driveAccount", email);
  setSetting("driveLastError", "");
  return email;
}

export function disconnect() {
  setSetting("driveRefreshToken", "");
  cachedToken = null;
}

async function accessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.token;
  const refreshToken = getSetting("driveRefreshToken");
  if (!refreshToken) throw new Error("Google Drive isn't connected");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const reason = data.error_description || data.error || `token refresh failed (${res.status})`;
    // revoked/expired grant — needs the owner to reconnect from Settings
    if (data.error === "invalid_grant") setSetting("driveLastError", "Google Drive access was revoked or expired — reconnect it in Settings.");
    throw new Error(reason);
  }
  cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
  return cachedToken.token;
}

export async function driveFetch(url, options = {}) {
  const token = await accessToken();
  return fetch(url, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` } });
}

async function apiError(res, what) {
  const body = await res.text().catch(() => "");
  const err = new Error(`${what} failed (${res.status}): ${body.slice(0, 300)}`);
  err.status = res.status;
  return err;
}

function clearFolderIds() {
  db.prepare(`DELETE FROM settings WHERE key LIKE 'driveFolder:%'`).run();
}

async function createFolder(name, parentId) {
  const res = await driveFetch(`${API}/files?fields=id&supportsAllDrives=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  if (!res.ok) throw await apiError(res, "Creating Drive folder");
  return (await res.json()).id;
}

// checked at most every 10 min per folder, not on every upload
const folderCheckedAt = new Map();
async function folderStillThere(id) {
  const last = folderCheckedAt.get(id);
  if (last && Date.now() - last < 10 * 60 * 1000) return true;
  const res = await driveFetch(`${API}/files/${id}?fields=id,trashed&supportsAllDrives=true`);
  if (!res.ok) return false;
  const data = await res.json();
  if (data.trashed) return false;
  folderCheckedAt.set(id, Date.now());
  return true;
}

// "Lead Hammer Photos/<subfolder>", created on first use and remembered. If
// someone deletes the folder in Drive, the next upload makes a fresh one.
export async function folderFor(subfolderName) {
  const rootKey = "driveFolder:root";
  let rootId = getSetting(rootKey);
  if (!rootId || !(await folderStillThere(rootId))) {
    clearFolderIds();
    rootId = await createFolder(ROOT_FOLDER_NAME, null);
    setSetting(rootKey, rootId);
  }
  const key = `driveFolder:${subfolderName}`;
  let id = getSetting(key);
  if (!id || !(await folderStillThere(id))) {
    id = await createFolder(subfolderName, rootId);
    setSetting(key, id);
  }
  return id;
}

// resumable upload, streamed from disk — videos can be up to 100 MB, which
// shouldn't be read into the server's (small) memory all at once
export async function uploadFile({ stream, size, name, mimeType, parentId }) {
  const start = await driveFetch(`${UPLOAD_API}/files?uploadType=resumable&supportsAllDrives=true&fields=id,size`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": mimeType,
      "X-Upload-Content-Length": String(size),
    },
    body: JSON.stringify({ name, parents: [parentId] }),
  });
  if (!start.ok) throw await apiError(start, "Starting Drive upload");
  const sessionUrl = start.headers.get("location");
  if (!sessionUrl) throw new Error("Drive didn't return an upload session");

  const res = await fetch(sessionUrl, {
    method: "PUT",
    headers: { "Content-Type": mimeType, "Content-Length": String(size) },
    body: stream,
    duplex: "half",
  });
  if (!res.ok) throw await apiError(res, "Drive upload");
  const data = await res.json();
  return { id: data.id, size: Number(data.size) };
}

// GET the file's bytes, passing a Range header through so iOS Safari can
// seek/play videos the same way it could from local disk
export async function downloadFile(fileId, { range, signal } = {}) {
  return driveFetch(`${API}/files/${fileId}?alt=media&supportsAllDrives=true`, {
    headers: range ? { Range: range } : {},
    signal,
  });
}

// trash rather than hard-delete, so a photo removed in the app by mistake
// can still be pulled back out of Drive's trash for 30 days
export async function trashFile(fileId) {
  const res = await driveFetch(`${API}/files/${fileId}?supportsAllDrives=true`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
  if (!res.ok && res.status !== 404) throw await apiError(res, "Trashing Drive file");
}

export function recordDriveError(message) {
  setSetting("driveLastError", message ? String(message).slice(0, 500) : "");
}
export function lastDriveError() {
  return getSetting("driveLastError");
}
