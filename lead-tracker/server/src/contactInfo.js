// Shared validation for the optional phone / email on crews and subs.

// phone is kept as typed, trimmed (blank is fine); it just has to hold a
// plausible number of digits so a typo doesn't silently break texting later
export function cleanPhone(raw) {
  const phone = String(raw ?? "").trim().slice(0, 30);
  if (!phone) return { ok: true, value: "" };
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15 || !/^[\d\s()+.\-x]+$/i.test(phone)) {
    return { ok: false, error: "That phone number doesn't look right" };
  }
  return { ok: true, value: phone };
}

export function cleanEmail(raw) {
  const email = String(raw ?? "").trim().slice(0, 120);
  if (!email) return { ok: true, value: "" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email doesn't look right" };
  return { ok: true, value: email };
}
