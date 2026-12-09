/** Keeps digits only and strips Indian country/trunk prefixes so the same number always matches. */
export function normalizeMobile(raw: string): string {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

export function isValidMobile(normalized: string): boolean {
  return /^\d{10,15}$/.test(normalized);
}

/** Escape user input before using it inside a RegExp (search boxes). */
export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
