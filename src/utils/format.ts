const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹20,00,000 */
export function formatINR(value: number): string {
  const sign = value < 0 ? '−' : '';
  return `${sign}₹${inr.format(Math.round(Math.abs(value)))}`;
}

/** ₹20.0 L / ₹1.24 Cr */
export function formatINRShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(abs >= 1e6 ? 1 : 2)} L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)} K`;
  return `${sign}₹${Math.round(abs)}`;
}

/** PDF-safe (standard fonts have no ₹ glyph) */
export function formatRs(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}Rs. ${inr.format(Math.round(Math.abs(value)))}`;
}

export function formatSqft(value: number): string {
  return `${num.format(Math.round(value))} sq.ft.`;
}

export function formatNum(value: number, digits = 0): string {
  if (digits > 0) return new Intl.NumberFormat('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  return num.format(Math.round(value));
}

export function formatMonths(months: number | null): string {
  if (months === null || !isFinite(months)) return '> 5 yrs';
  if (months < 12) return `${months.toFixed(1)} mo`;
  const yrs = Math.floor(months / 12);
  const mo = Math.round(months - yrs * 12);
  if (mo === 0) return `${yrs} yr${yrs > 1 ? 's' : ''}`;
  if (mo === 12) return `${yrs + 1} yrs`;
  return `${yrs}y ${mo}m`;
}

export function formatPct(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}

export const FT_TO_M = 0.3048;
