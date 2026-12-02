// Where job photos/videos and warranty photos actually live.
//
// Uploads still land on the Render disk first (so they show up instantly and
// an upload never depends on Google being reachable). A background sweep then
// copies each one into Google Drive — "Lead Hammer Photos/<category>" — and,
// once Drive confirms it has the whole file, deletes the local copy. After
// that the app streams the file back from Drive whenever someone views it.
//
// If Drive isn't connected, nothing changes: files just stay on disk like
// before. Measurement photos are deliberately left out — they're already
// shrunk server-side and the measuring code reads them straight from disk.
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { db } from "./db.js";
import { JOB_MEDIA_DIR, WARRANTY_PHOTOS_DIR } from "./uploads.js";
import {
  driveConnected,
  folderFor,
  uploadFile,
  downloadFile,
  trashFile,
  recordDriveError,
} from "./googleDrive.js";

db.exec(`
  CREATE TABLE IF NOT EXISTS drive_files (
    filename TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    driveFileId TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    uploadedAt TEXT NOT NULL
  );
`);

export const CATEGORIES = {
  job: {
    dir: JOB_MEDIA_DIR,
    folder: "Job photos & videos",
    // only files the database still points at get uploaded; the name makes
    // the Drive folder browsable by customer
    lookup: db.prepare(
      `SELECT l.name AS name, m.createdAt AS createdAt FROM lead_media m LEFT JOIN leads l ON l.id = m.leadId WHERE m.filename = ?`
    ),
  },
  warranty: {
    dir: WARRANTY_PHOTOS_DIR,
    folder: "Warranty photos",
    lookup: db.prepare(
      `SELECT r.name AS name, p.createdAt AS createdAt, p.type AS type FROM warranty_photos p LEFT JOIN warranty_requests r ON r.id = p.requestId WHERE p.filename = ?`
    ),
  },
};

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};
const mimeFor = (filename) => MIME_BY_EXT[path.extname(filename).toLowerCase()] || "application/octet-stream";

const getDriveRow = db.prepare(`SELECT * FROM drive_files WHERE filename = ?`);
const insertDriveRow = db.prepare(
  `INSERT OR REPLACE INTO drive_files (filename, category, driveFileId, size, uploadedAt) VALUES (?, ?, ?, ?, ?)`
);
const deleteDriveRow = db.prepare(`DELETE FROM drive_files WHERE filename = ?`);

function localPath(category, filename) {
  return path.join(CATEGORIES[category].dir, filename);
}

// replaces res.sendFile for the media/photo routes: local copy if it's still
// here, otherwise streamed from Drive (with Range support for video seeking)
export async function sendMedia(category, filename, req, res) {
  const local = localPath(category, filename);
  if (fs.existsSync(local)) {
    return res.sendFile(local, (err) => {
      if (err && !res.headersSent) res.status(404).end();
    });
  }
  const row = getDriveRow.get(filename);
  if (!row) return res.status(404).end();

  const controller = new AbortController();
  res.on("close", () => controller.abort());
  try {
    const upstream = await downloadFile(row.driveFileId, { range: req.headers.range, signal: controller.signal });
    if (!upstream.ok && upstream.status !== 206) {
      if (!res.headersSent) res.status(upstream.status === 404 ? 404 : 502).end();
      return;
    }
    res.status(upstream.status);
    res.setHeader("Content-Type", mimeFor(filename));
    res.setHeader("Accept-Ranges", "bytes");
    for (const h of ["content-length", "content-range"]) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    // stored filenames are random UUIDs that never get reused, so the browser
    // can keep a copy for good and not hit Drive again for the same photo
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    Readable.fromWeb(upstream.body).on("error", () => res.destroy()).pipe(res);
  } catch (err) {
    if (err.name === "AbortError") return;
    console.error(`Drive fetch failed for ${filename}:`, err.message);
    if (!res.headersSent) res.status(502).end();
  }
}

// whole file as a Buffer (payee PDFs embed job photos)
export async function readMedia(category, filename) {
  const local = localPath(category, filename);
  if (fs.existsSync(local)) return fs.promises.readFile(local);
  const row = getDriveRow.get(filename);
  if (!row) return null;
  try {
    const res = await downloadFile(row.driveFileId);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

// called after the DB row for a photo/video is deleted in the app
export function removeMedia(category, filename) {
  fs.unlink(localPath(category, filename), () => {});
  const row = getDriveRow.get(filename);
  if (!row) return;
  deleteDriveRow.run(filename);
  if (driveConnected()) {
    trashFile(row.driveFileId).catch((err) => console.error(`Couldn't trash ${filename} in Drive:`, err.message));
  }
}

function driveName(category, filename, info) {
  const date = (info.createdAt || "").slice(0, 10);
  const who = (info.name || "Unknown").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80);
  const kind = info.type ? ` ${info.type}` : "";
  return `${who}${kind} ${date} ${filename.slice(0, 8)}${path.extname(filename).toLowerCase()}`;
}

// a file multer is still writing (an upload in progress) must not be touched
const MIN_AGE_MS = 60 * 1000;

let sweeping = false;
let sweepAgain = false;

export function pendingLocalCount() {
  let n = 0;
  for (const cat of Object.values(CATEGORIES)) {
    try {
      n += fs.readdirSync(cat.dir).filter((f) => !f.startsWith(".")).length;
    } catch {
      // folder missing — nothing pending there
    }
  }
  return n;
}

export function offloadedStats() {
  return db.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS bytes FROM drive_files`).get();
}

async function offloadOne(category, filename) {
  const cat = CATEGORIES[category];
  const file = localPath(category, filename);
  const stat = await fs.promises.stat(file);
  if (Date.now() - stat.mtimeMs < MIN_AGE_MS) return false;

  const info = cat.lookup.get(filename);
  // not referenced by any lead/warranty request (e.g. left over from a failed
  // upload) — leave it alone rather than guess
  if (!info) return false;

  const existing = getDriveRow.get(filename);
  if (existing && existing.size === stat.size) {
    // already safely in Drive from an earlier run that didn't get to the delete
    await fs.promises.unlink(file);
    return true;
  }

  const parentId = await folderFor(cat.folder);
  const uploaded = await uploadFile({
    stream: Readable.toWeb(fs.createReadStream(file)),
    size: stat.size,
    name: driveName(category, filename, info),
    mimeType: mimeFor(filename),
    parentId,
  });
  if (uploaded.size !== stat.size) {
    throw new Error(`Drive copy of ${filename} is ${uploaded.size} bytes, expected ${stat.size} — keeping local copy`);
  }

  // the photo may have been deleted in the app while it was uploading
  if (!cat.lookup.get(filename)) {
    await trashFile(uploaded.id).catch(() => {});
    return false;
  }
  insertDriveRow.run(filename, category, uploaded.id, stat.size, new Date().toISOString());
  await fs.promises.unlink(file);
  return true;
}

export async function sweepToDrive() {
  if (!driveConnected()) return;
  if (sweeping) {
    sweepAgain = true;
    return;
  }
  sweeping = true;
  let moved = 0;
  try {
    for (const [category, cat] of Object.entries(CATEGORIES)) {
      let files = [];
      try {
        files = fs.readdirSync(cat.dir).filter((f) => !f.startsWith("."));
      } catch {
        continue;
      }
      // one at a time keeps memory and bandwidth use low on a small server
      for (const filename of files) {
        try {
          if (await offloadOne(category, filename)) moved++;
        } catch (err) {
          console.error(`Drive offload failed for ${category}/${filename}:`, err.message);
          recordDriveError(err.message);
          // auth problem — no point hammering Google with the rest
          if (/token|revoked|connected|invalid_grant|401/i.test(err.message)) return;
        }
      }
    }
    if (moved) {
      console.log(`Moved ${moved} file(s) to Google Drive`);
      recordDriveError("");
    }
  } finally {
    sweeping = false;
    if (sweepAgain) {
      sweepAgain = false;
      setTimeout(() => sweepToDrive(), 5000);
    }
  }
}

// nudge after an upload: waits past MIN_AGE_MS so the fresh files qualify
export function scheduleSweepSoon() {
  setTimeout(() => sweepToDrive().catch(() => {}), MIN_AGE_MS + 5000);
}

export function startDriveSweepScheduler() {
  setTimeout(() => sweepToDrive().catch(() => {}), 30 * 1000);
  setInterval(() => sweepToDrive().catch(() => {}), 10 * 60 * 1000);
}
