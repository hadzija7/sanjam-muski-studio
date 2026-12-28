/**
 * Normalizes phone numbers as barbers type them ("062 419 722", "0038162…",
 * "+381 62/419-722") to E.164. Numbers without a country code are treated as Serbian.
 */
export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let digits = trimmed.replace(/[^\d+]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (digits.includes("+", 1)) return null;
  if (!digits.startsWith("+")) {
    if (digits.startsWith("381")) digits = `+${digits}`;
    else if (digits.startsWith("0")) digits = `+381${digits.slice(1)}`;
    else digits = `+381${digits}`;
  }
  if (digits.startsWith("+3810")) digits = `+381${digits.slice(5)}`;
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** "+38162419722" → "062 419 722"; foreign numbers stay international. */
export function formatPhone(e164: string): string {
  if (!e164) return "";
  if (!e164.startsWith("+381")) return e164;
  const national = `0${e164.slice(4)}`;
  const rest = national.slice(3);
  return [national.slice(0, 3), rest.slice(0, 3), rest.slice(3)].filter(Boolean).join(" ");
}
