// Fastest top-10 word frequency (Node 22, standard library only).
//
// Input: the only file in /input, ASCII lowercase words (a-z) separated by
// whitespace. Output: /output/<id>.out, the ten most frequent words as
// "<word> <count>", count descending, ties lexicographically ascending.
//
// Why not a Map of substrings? Splitting a multi-megabyte file allocates a
// string per token and hashes it on every lookup. Instead this scans the raw
// bytes once and counts in a custom open-addressing table held in one
// Int32Array (stride 6: start, length, count, key1, key2, hash):
//   - key1/key2 pack the first eight letters exactly, four bytes each, so a
//     word of up to eight letters is identified by (length, key1, key2)
//     with no string allocation and no byte comparison.
//   - A longer word also folds its tail bytes into the stored hash, and a
//     hash/length/packed-prefix match is always confirmed by comparing every
//     remaining byte, so hash collisions can never merge distinct words
//     (including the 3,000-letter words sharing a 2,999-letter prefix).
//   - The hash only chooses the probe slot; equality never rests on it.
// The table starts small and doubles at half load, so few-distinct inputs
// pay almost nothing to allocate or scan it, while many-distinct inputs keep
// probes short. Selection keeps the current ten best plus the worst of them,
// so most distinct words are rejected by one integer comparison; the
// lexicographic tie-break is consulted only on an exact count tie.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const name = readdirSync('/input').find((f) => f.endsWith('.in'));
if (!name) process.exit(0);
const buf = readFileSync('/input/' + name);
const b = buf;
const n = b.length;

let cap = 4096;
while (cap < (n >> 6) && cap < 65536) cap <<= 1;
let mask = cap - 1;
let t = new Int32Array(cap * 6);
let used = 0;
let growAt = cap >> 1;

let i = 0;
while (i < n) {
  let c = b[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let a = 0, d = 0, p = 0;
  while (i < n) {
    c = b[i];
    if (c < 97 || c > 122) break;
    if (p < 4) a = (a << 8) | c;
    else if (p < 8) d = (d << 8) | c;
    p++;
    i++;
  }
  const len = p;
  let h = Math.imul(a, 0x85ebca6b) ^ Math.imul(d + len, 0xc2b2ae35);
  if (len > 8) {
    for (let j = start + 8; j < i; j++) h = Math.imul(h ^ b[j], 0x01000193);
  }
  h ^= h >>> 16;

  let idx = h & mask;
  for (;;) {
    const o = idx * 6;
    const cnt = t[o + 2];
    if (cnt === 0) {
      t[o] = start; t[o + 1] = len; t[o + 2] = 1;
      t[o + 3] = a; t[o + 4] = d; t[o + 5] = h;
      if (++used >= growAt) {
        const old = t, ocap = cap;
        cap <<= 1; mask = cap - 1; growAt = cap >> 1;
        t = new Int32Array(cap * 6);
        for (let s = 0; s < ocap; s++) {
          const oo = s * 6;
          if (old[oo + 2] === 0) continue;
          let ni = old[oo + 5] & mask;
          while (t[ni * 6 + 2] !== 0) ni = (ni + 1) & mask;
          const no = ni * 6;
          t[no] = old[oo]; t[no + 1] = old[oo + 1]; t[no + 2] = old[oo + 2];
          t[no + 3] = old[oo + 3]; t[no + 4] = old[oo + 4]; t[no + 5] = old[oo + 5];
        }
      }
      break;
    }
    if (t[o + 5] === h && t[o + 1] === len && t[o + 3] === a && t[o + 4] === d) {
      if (len <= 8) { t[o + 2]++; break; }
      const st = t[o];
      let eq = 1;
      for (let j = 8; j < len; j++) {
        if (b[st + j] !== b[start + j]) { eq = 0; break; }
      }
      if (eq) { t[o + 2]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Keep the ten best; `worst` is the entry that would be evicted first
// (lowest count, and among those the lexicographically largest word).
function lexLess(s1, l1, s2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let j = 0; j < m; j++) {
    const x = b[s1 + j], y = b[s2 + j];
    if (x !== y) return x < y;
  }
  return l1 < l2;
}

const tc = new Int32Array(10), ts = new Int32Array(10), tl = new Int32Array(10);
let tn = 0, worst = 0, worstCount = 0;
function recomputeWorst() {
  worst = 0;
  for (let j = 1; j < tn; j++) {
    if (tc[j] < tc[worst] ||
        (tc[j] === tc[worst] && lexLess(ts[worst], tl[worst], ts[j], tl[j]))) {
      worst = j;
    }
  }
  worstCount = tc[worst];
}

for (let idx = 0; idx < cap; idx++) {
  const o = idx * 6;
  const cnt = t[o + 2];
  if (cnt === 0) continue;
  if (tn < 10) {
    tc[tn] = cnt; ts[tn] = t[o]; tl[tn] = t[o + 1];
    if (++tn === 10) recomputeWorst();
    continue;
  }
  if (cnt < worstCount) continue;
  if (cnt === worstCount && !lexLess(t[o], t[o + 1], ts[worst], tl[worst])) continue;
  tc[worst] = cnt; ts[worst] = t[o]; tl[worst] = t[o + 1];
  recomputeWorst();
}

const order = [];
for (let j = 0; j < tn; j++) order.push(j);
order.sort((x, y) => tc[y] - tc[x] || (lexLess(ts[x], tl[x], ts[y], tl[y]) ? -1 : 1));

let out = '';
for (const j of order) {
  out += buf.toString('latin1', ts[j], ts[j] + tl[j]) + ' ' + tc[j] + '\n';
}
writeFileSync('/output/' + name.slice(0, -3) + '.out', out);
