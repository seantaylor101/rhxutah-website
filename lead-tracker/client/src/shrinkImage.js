// Shrinks phone photos in the browser before they're uploaded. A modern phone
// photo is 3–8 MB at 4000+ px; at 2048 px on the long side and JPEG quality
// 0.82 it's ~300–600 KB and still plenty sharp for the crew, warranty records
// and on-photo measuring (measure lines are stored in 0..1 image space, so a
// smaller copy of the same photo measures identically). That makes uploads
// roughly 10x faster on a cell connection and keeps storage small.
//
// Anything this can't decode (a video, or a HEIC on a browser without HEIC
// support) is passed through untouched, so a shrink failure never blocks an
// upload — it just uploads the original like before.

const MAX_EDGE = 2048;
const QUALITY = 0.82;
// already small enough that re-encoding wouldn't save much
const SKIP_UNDER_BYTES = 500 * 1024;

const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

function looksLikeImage(file) {
  if (file.type && file.type.startsWith("image/")) return true;
  // library picks on some phones arrive with an empty/generic mimetype
  return IMAGE_EXT.test(file.name || "");
}

async function decode(file) {
  // createImageBitmap applies the EXIF orientation for us, so a portrait
  // photo stays portrait after the re-encode drops the EXIF block
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // fall through to <img>, which some Safari versions handle better
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function shrinkImage(file) {
  if (!looksLikeImage(file)) return file;
  try {
    const source = await decode(file);
    const width = source.width || source.naturalWidth;
    const height = source.height || source.naturalHeight;
    if (!width || !height) return file;

    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    if (scale === 1 && file.size < SKIP_UNDER_BYTES) return file;

    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    // white under any transparent PNG areas instead of black after JPEG
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    if (typeof source.close === "function") source.close();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file;

    const base = (file.name || "photo").replace(/\.[^.]+$/, "");
    return new File([blob], `${base}.jpg`, { type: "image/jpeg", lastModified: file.lastModified || Date.now() });
  } catch {
    return file;
  }
}

// one at a time rather than Promise.all — decoding several 12 MP photos at
// once can run an older phone out of memory and crash the tab
export async function shrinkImages(files) {
  const out = [];
  for (const file of Array.from(files || [])) out.push(await shrinkImage(file));
  return out;
}
