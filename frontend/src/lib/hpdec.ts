/**
 * Small exact decimal helpers on BigInt fixed point, for deep-zoom view centres.
 *
 * A decimal string is parsed into an integer `v` scaled by 10^d. Floats are
 * converted *exactly* (IEEE-754 mantissa · 2^e) before rounding to d digits,
 * so adding a float offset to a decimal centre loses nothing but the final
 * rounding at 10^-d. No floating point is involved in the decimal part.
 */
export const HP_RE = /^[+-]?(\d{1,7}(\.\d*)?|\.\d+)([eE][+-]?\d{1,4})?$/;

const TEN = 10n;
const pow10 = (n: number): bigint => TEN ** BigInt(n);

export function isHp(s: unknown): s is string {
  return typeof s === 'string' && s.length <= 1100 && HP_RE.test(s.trim());
}

/** Round a ratio n / q (q > 0) to the nearest integer, halves away from zero. */
function roundDiv(n: bigint, q: bigint): bigint {
  const neg = n < 0n;
  const a = neg ? -n : n;
  const r = (a * 2n + q) / (2n * q);
  return neg ? -r : r;
}

/** Decimal string -> integer scaled by 10^d (rounded). */
export function parseDec(s: string, d: number): bigint {
  const t = s.trim();
  if (!HP_RE.test(t)) throw new Error(`invalid decimal: ${s}`);
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(t);
  if (!m) throw new Error(`invalid decimal: ${s}`);
  const neg = m[1] === '-';
  const intPart = m[2] || '0';
  const frac = m[3] || '';
  const exp = Number(m[4] || 0);
  const digits = BigInt(intPart + frac); // value = digits · 10^(exp - frac.length)
  const shift = exp - frac.length + d;
  let v: bigint;
  if (shift >= 0) v = digits * pow10(shift);
  else v = roundDiv(digits, pow10(-shift));
  return neg ? -v : v;
}

/** Integer scaled by 10^d -> shortest decimal string (no exponent, trailing zeros trimmed). */
export function formatDec(v: bigint, d: number): string {
  const neg = v < 0n;
  let s = (neg ? -v : v).toString().padStart(d + 1, '0');
  const ip = s.slice(0, s.length - d);
  let fp = d > 0 ? s.slice(s.length - d) : '';
  fp = fp.replace(/0+$/, '');
  s = fp ? `${ip}.${fp}` : ip;
  return neg && s !== '0' ? `-${s}` : s;
}

/** Exact float -> integer scaled by 10^d (rounded once). */
export function floatToFixed(x: number, d: number): bigint {
  if (!Number.isFinite(x)) throw new Error('non-finite');
  if (x === 0) return 0n;
  const buf = new DataView(new ArrayBuffer(8));
  buf.setFloat64(0, x);
  const hi = buf.getUint32(0);
  const lo = buf.getUint32(4);
  const neg = hi >>> 31 === 1;
  const expBits = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e: number;
  if (expBits === 0)
    e = -1074; // subnormal
  else {
    mant |= 1n << 52n;
    e = expBits - 1075;
  }
  let v: bigint;
  if (e >= 0) v = (mant << BigInt(e)) * pow10(d);
  else v = roundDiv(mant * pow10(d), 1n << BigInt(-e));
  return neg ? -v : v;
}

/** Exact decimal string of a float, rounded to d fractional digits. */
export function floatToDec(x: number, d: number): string {
  return formatDec(floatToFixed(x, d), d);
}

/** s + delta (delta a float), result rounded to d fractional digits. */
export function addFloat(s: string, delta: number, d: number): string {
  return formatDec(parseDec(s, d) + floatToFixed(delta, d), d);
}

/** a − b as a float (correctly rounded from the exact difference at d digits). */
export function diffToNumber(a: string, b: string, d: number): number {
  return Number(formatDec(parseDec(a, d) - parseDec(b, d), d));
}

/** Fractional digits kept for a view of width `span`: its scale + 30 guard digits (≈ 10^-27 of a pixel). */
export function hpDigits(span: number): number {
  return Math.max(30, Math.ceil(-Math.log10(span)) + 30);
}

/** Round a decimal string to d fractional digits. */
export function roundDec(s: string, d: number): string {
  return formatDec(parseDec(s, d), d);
}
