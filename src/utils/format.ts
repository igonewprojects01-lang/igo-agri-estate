const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹20,00,000 */
export function formatINR(value: number): string {
  const sign = value < 0 ? '−' : '';
  return `${sign}₹${inr.format(Math.round(Math.abs(value)))}`;
}

/** Every on-screen amount is shown in full Indian rupees: ₹23,74,717 */
export const formatINRShort = formatINR;

/** Amount in words for helper lines: "23.75 lakh rupees" / "1.24 crore rupees" */
export function formatINRWords(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? 'minus ' : '';
  if (abs >= 1e7) return `${sign}${(abs / 1e7).toFixed(2)} crore rupees`;
  if (abs >= 1e5) return `${sign}${(abs / 1e5).toFixed(2)} lakh rupees`;
  return `${sign}${inr.format(Math.round(abs))} rupees`;
}

/** Compact rupee label for chart axes only: ₹20 L / ₹1.2 Cr */
export function formatINRAxis(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1e7) return `${sign}₹${+(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${+(abs / 1e5).toFixed(1)} L`;
  return `${sign}₹${inr.format(Math.round(abs))}`;
}

/** PDF-safe (standard fonts have no ₹ glyph): INR 23,74,717 */
export function formatRs(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}INR ${inr.format(Math.round(Math.abs(value)))}`;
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
