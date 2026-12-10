// Shared validation for the optional phone / email on crews and subs.

// Phones and emails copied from iPhone contacts (or pasted from Messages)
// often carry invisible characters: bidi marks (U+202A…U+202E, U+2066…U+2069),
// zero-width spaces/joiners (U+200B…U+200D, U+2060, U+FEFF), and unicode
// dashes (U+2010…U+2015, U+2212) or spaces (U+00A0, U+2000…U+200A, U+202F).
// None of them are visible on screen, so strip / normalize them before
// checking, and store the cleaned value.
const INVISIBLE = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/g;
const UNICODE_DASH = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;
const UNICODE_SPACE = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

export function normalizeContactText(raw) {
  return String(raw ?? "")
    .normalize("NFKC") // full-width digits / letters → plain ones
    .replace(INVISIBLE, "")
    .replace(UNICODE_DASH, "-")
    .replace(UNICODE_SPACE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// phone is kept as typed (cleaned), blank is fine; it just has to hold a
// plausible number of digits so a typo doesn't silently break texting later
export function cleanPhone(raw) {
  const phone = normalizeContactText(raw).slice(0, 30);
  if (!phone) return { ok: true, value: "" };
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15 || !/^[\d\s()+.\-x]+$/i.test(phone)) {
    return { ok: false, error: "That phone number doesn't look right. Use digits, like (801) 555-0123." };
  }
  return { ok: true, value: phone };
}

export function cleanEmail(raw) {
  const email = normalizeContactText(raw).replace(/\s+/g, "").slice(0, 120);
  if (!email) return { ok: true, value: "" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email doesn't look right. It should look like name@example.com." };
  return { ok: true, value: email };
}
