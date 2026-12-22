export function rng(seed: number) {
  let s = seed >>> 0;
  const u = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  return { u, normal, logn: (sd: number) => Math.exp(sd * normal()), weibull: (shape: number) => Math.pow(-Math.log(1 - u()), 1 / shape) };
}
export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export function quantile(a: number[], q: number): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo);
}
export function ranks(a: number[]): number[] {
  const order = a.map((_, i) => i).sort((i, j) => a[i] - a[j]);
  const r = new Array(a.length);
  order.forEach((i, k) => (r[i] = k));
  return r;
}
export function spearman(a: number[], b: number[]): number {
  const x = ranks(a);
  const y = ranks(b);
  const m = (a.length - 1) / 2;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - m) * (y[i] - m);
    sxx += (x[i] - m) ** 2;
  }
  return sxx ? sxy / sxx : 0;
}
/** Chance that a random value from `high` is larger than one from `low` (0.5 = cannot tell apart). */
export function auc(high: number[], low: number[]): number {
  let n = 0;
  for (const a of high) for (const b of low) n += a > b ? 1 : a === b ? 0.5 : 0;
  return high.length && low.length ? n / (high.length * low.length) : 0.5;
}
