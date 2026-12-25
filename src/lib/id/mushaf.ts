import { AYAH_SIZE } from "./ayah-size";
import { SURAHS } from "./surahs";

/** [السورة، الآية] */
export type Pos = [number, number];
/** 1 لمن يحفظ من البقرة إلى الناس، و‎-1 لمن يحفظ من الناس إلى البقرة */
export type Dir = 1 | -1;

// موضع كل سورة، ومجموع المقادير حتى كل آية (بالألف من الوجه)
let table: { first: number[]; sum: number[] } | null = null;
function load() {
  if (table) return table;
  const first: number[] = [];
  let n = 0;
  for (const [, c] of SURAHS) {
    first.push(n);
    n += c;
  }
  const sum = [0];
  for (let i = 0; i < n; i++) sum.push(sum[i] + parseInt(AYAH_SIZE.slice(i * 2, i * 2 + 2), 36));
  return (table = { first, sum });
}
const size = (s: number, a: number, b: number) => {
  const { first, sum } = load();
  return sum[first[s - 1] + b] - sum[first[s - 1] + a - 1];
};
const half = (thousandths: number) => Math.max(0.5, Math.round(thousandths / 500) / 2);

/** كم وجهًا بين الموضعين، لأقرب نصف. null إن كانت النهاية قبل البداية في السورة نفسها. */
export function pagesBetween(f: Pos, t: Pos): number | null {
  if (f[0] === t[0]) return t[1] < f[1] ? null : half(size(f[0], f[1], t[1]));
  const d = t[0] > f[0] ? 1 : -1;
  let n = size(f[0], f[1], SURAHS[f[0] - 1][1]) + size(t[0], 1, t[1]);
  for (let s = f[0] + d; s !== t[0]; s += d) n += size(s, 1, SURAHS[s - 1][1]);
  return half(n);
}

/** الموضع التالي، ومن بلغ آخر المصحف يبدأ من أوله */
export function nextPos([s, a]: Pos, dir: Dir): Pos {
  if (a < SURAHS[s - 1][1]) return [s, a + 1];
  const n = s + dir;
  return [n > 114 ? 1 : n < 1 ? 114 : n, 1];
}

/** أين ينتهي من بدأ من f وسمّع هذا العدد من الأوجه: أقرب آخر آية */
export function endAfter(f: Pos, pages: number, dir: Dir): Pos {
  const want = pages * 1000;
  let got = 0;
  let last: Pos = f;
  for (let s = f[0], a = f[1]; s >= 1 && s <= 114; s += dir, a = 1)
    for (; a <= SURAHS[s - 1][1]; a++) {
      const w = size(s, a, a);
      if (got && got + w - want > want - got) return last;
      got += w;
      last = [s, a];
      if (got >= want) return last;
    }
  return last;
}
