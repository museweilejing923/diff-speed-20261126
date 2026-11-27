// solve.js — diff entry (WASM core + JS fallback).
// Core: hash-anchor split Myers compiled to WebAssembly (AssemblyScript),
// embedded as base64; dependency-free ES module. Falls back to a pure-JS
// implementation (same algorithm) for non-ASCII input or if WebAssembly
// is unavailable / the WASM path reports an error.
const WASM_B64 = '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agsiAUGQDEGMDCgCACID/AoAACABIANqIQUgByATayIBRQRAIAVBMDoAACAFQQFqDAELQQAhByABIQMDQCADQQBKBEAgB0EBaiEHIANBCm0hAwwBCwsgBSAHaiEDA0AgAUEASgRAIANBAWsiAyABQQpvQTBqOgAAIAFBCm0hAQwBCwsgBSAHagsiAUEKOgAAIAFBAWohBSAIIQEDQCABIAggEGpIBEAgAUEEdCIDIA9qKAIAIQcgDyADQQRqaigCACESIA8gA0EIamooAgAhEyAPIANBDGpqKAIAIQMDQCAGIAdIBEAgBUE9OgAAIBUgBkEBakECdGooAgAgFSAGQQJ0aigCACIWayEYIAVBAWoiBSAAIBZqIBj8CgAAIAUgGGohBSAJRSAGIA1BAWtGcQRAIAVBCjoAACAFQQFqIgVBJToAACAFQQFqIgVBCjoAACAFQQFqIQULIAZBAWohBgwBCwtBACEGA0AgBiATSARAIAVBLToAACAFQQFqIgUgFSAGIAdqIhZBAnRqKAIAIhggAGogFSAWQQFqQQJ0aigCACAYayIY/AoAACAFIBhqIQUgCUUgFiANQQFrRnEEQCAFQQo6AAAgBUEBaiIFQSU6AAAgBUEBaiIFQQo6AAAgBUEBaiEFCyAGQQFqIQYMAQsLQQAhBgNAIAMgBkoEQCAFQSs6AAAgBUEBaiIFIBcgBiASaiIWQQJ0aigCACIYIAJqIBcgFkEBakECdGooAgAgGGsiGPwKAAAgBSAYaiEFIAxFIBYgDkEBa0ZxBEAgBUEKOgAAIAVBAWoiBUElOgAAIAVBAWoiBUEKOgAAIAVBAWohBQsgBkEBaiEGDAELCyAHIBNqIQYgAUEBaiEBDAELCwNAIAYgFEgEQCAFQT06AAAgFSAGQQFqQQJ0aigCACAVIAZBAnRqKAIAIgNrIQcgBUEBaiIBIAAgA2ogB/wKAAAgASAHaiEFIAlFIAYgDUEBa0ZxBEAgBUEKOgAAIAVBAWoiAUElOgAAIAFBAWoiAUEKOgAAIAFBAWohBQsgBkEBaiEGDAELCyARQQFqIREMAQsLIAUgBGsLC6QDFwBBjAgLAhwBAEGYCAsGBAAAAAABAEG/CAsB/wBBzggLAv//AEHdCAsD////AEHsCAsE/////wBB+wgLBf//////AEGKCQsG////////AEGZCQuHAf////////8AAAAAAAAAAP//////////AAAAAAAAAP///////////wAAAAAAAP////////////8AAAAAAP//////////////AAAAAP///////////////wAAAP////////////////8AAP//////////////////AP///////////////////wBBrAoLASwAQbgKCxsEAAAAEwAAAG1ha2VmdW4tZGlmZi8xIG9sZD0AQdwKCwEcAEHoCgsNBAAAAAUAAAAgbmV3PQBB/AoLARwAQYgLCw8EAAAABwAAACBodW5rcz0AQZwLCwEcAEGoCwsRBAAAAAkAAAAgZGVsZXRlZD0AQbwLCwEcAEHICwsSBAAAAAoAAAAgaW5zZXJ0ZWQ9AEHcCwsBHABB6AsLCgQAAAACAAAAQCAAQfwLCwEcAEGIDAsJBAAAAAEAAAAg';
let wasmRun = null;
let wasmMemory = null;
try {
  const bin = Uint8Array.from(atob(WASM_B64), (c) => c.charCodeAt(0));
  const inst = new WebAssembly.Instance(new WebAssembly.Module(bin), {});
  wasmMemory = inst.exports.memory;
  wasmRun = inst.exports.run;
} catch (e) {
  wasmRun = null;
}
const enc = new TextEncoder();
const dec = new TextDecoder();
// v3: adaptive workspace. The WASM's bump usage is:
//   hash table fixed 1.375MB (TABLE_CAP 65536) + line arrays ~1.5*(oldLen+newLen)
//   + gap arrays (runs/slots/LIS/changes, scale with the trimmed middle) + SCRATCH_CAP 8MB.
// Measured max non-scratch bump over practice+gen-120 is ~8.2MB at S~3.1MB (~2.7 bytes
// per input byte); 5 bytes/input-byte + 3MB fixed covers it with ~2x margin. SCRATCH_CAP
// 8MB supports a gap edit distance D up to ~2000 (observed max D is 69 over 124 cases);
// a larger gap returns -2 and falls back to the JS implementation (correct, slower).
// The try/catch below also guards against a trap (out-of-bounds write) so an
// undersized workspace degrades to the JS fallback instead of crashing the entry.
const SCRATCH_CAP = 8 * 1024 * 1024;
const WS_FIXED = 3 * 1024 * 1024;
function workspaceFor(oldLen, newLen) {
  return SCRATCH_CAP + WS_FIXED + 5 * (oldLen + newLen);
}
function align8(x) { return (x + 7) & ~7; }
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  if (wasmRun) {
    const oldText = input.old;
    const newText = input.new;
    const oldPtr = 1048576;
    const newPtr = align8(oldPtr + oldText.length);
    const outCap = 2 * (oldText.length + newText.length) + 65536;
    const outPtr = align8(newPtr + newText.length);
    const workPtr = align8(outPtr + outCap);
    const needed = workPtr + workspaceFor(oldText.length, newText.length);
    const cur = wasmMemory.buffer.byteLength;
    if (cur < needed) wasmMemory.grow(Math.ceil((needed - cur) / 65536));
    const buf = wasmMemory.buffer;
    const wOld = enc.encodeInto(oldText, new Uint8Array(buf, oldPtr, oldText.length));
    if (wOld.read === oldText.length) {
      const wNew = enc.encodeInto(newText, new Uint8Array(buf, newPtr, newText.length));
      if (wNew.read === newText.length) {
        let outLen = -1;
        try {
          outLen = wasmRun(oldPtr, wOld.written, newPtr, wNew.written, outPtr, workPtr, 0);
        } catch (e) {
          outLen = -1;
        }
        if (outLen >= 0) {
          if (typeof Buffer !== 'undefined') return Buffer.from(buf, outPtr, outLen).toString('latin1');
          return dec.decode(new Uint8Array(buf, outPtr, outLen));
        }
      }
    }
  }
  return runJS(input);
}

// Variant D: hash-anchor split, no string interning.
// Lines are identified by a 64-bit hash (FNV-1a + rotate-xor, both over the
// raw line bytes, final avalanche mix per line); a custom open-addressing
// table counts occurrences. Line strings are only materialised (sliced)
// for the few lines the patch actually prints. Gap Myers runs on table
// slot ids, so equal hash == equal line (collision odds ~2^-64).
// LIS lengths come from a reverse patience pass (binary search, no Fenwick).

const KEEP = '=';
const DELETE = '-';
const INSERT = '+';
const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;

// Scan text into per-line 64-bit hashes (h1,h2) and start offsets off[].
// off[n] = text.length (sentinel). Returns { h1, h2, off, n }.
// Arrays start small (text.length/16 lines) and double on demand, so a
// 1 MB text costs ~750 KB of arrays instead of 12 MB of over-allocation.
function scanLines(text) {
  const len = text.length;
  let cap = (len >> 4) + 1024;
  let h1 = new Int32Array(cap);
  let h2 = new Int32Array(cap);
  let off = new Int32Array(cap + 1);
  const grow = () => {
    cap *= 2;
    const a1 = new Int32Array(cap);
    a1.set(h1);
    h1 = a1;
    const a2 = new Int32Array(cap);
    a2.set(h2);
    h2 = a2;
    const a3 = new Int32Array(cap + 1);
    a3.set(off);
    off = a3;
  };
  let a = 0x811c9dc5;
  let b = 0x01000193;
  let start = 0;
  let n = 0;
  for (let k = 0; k < len; k++) {
    const c = text.charCodeAt(k);
    a = Math.imul(a ^ c, 0x01000193);
    b = (((b << 5) - b + c) | 0);
    if (c === 10) {
      // Final avalanche mix per line (cheap: once per line, not per char).
      let x = a;
      x ^= x >>> 16;
      x = Math.imul(x, 0x7feb352d);
      x ^= x >>> 15;
      let y = b;
      y ^= y >>> 16;
      y = Math.imul(y, 0x7feb352d);
      y ^= y >>> 15;
      if (n === cap) grow();
      h1[n] = x;
      h2[n] = y;
      off[n] = start;
      n++;
      start = k + 1;
      a = 0x811c9dc5;
      b = 0x01000193;
    }
  }
  if (start < len) {
    let x = a;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    let y = b;
    y ^= y >>> 16;
    y = Math.imul(y, 0x7feb352d);
    y ^= y >>> 15;
    if (n === cap) grow();
    h1[n] = x;
    h2[n] = y;
    off[n] = start;
    n++;
  }
  off[n] = len;
  return { h1, h2, off, n };
}

// Exact greedy Myers runs on integer ids (vA2's compressed-row version).
function editRuns(a, b, n, m) {
  const rows = [];
  let x = 0;
  while (x < n && x < m && a[x] === b[x]) x++;
  const row0 = new Int32Array(1);
  row0[0] = x;
  rows.push(row0);
  if (x === n && x === m) return x > 0 ? [{ kind: KEEP, count: x }] : [];
  let D = -1;
  let finalK = 0;
  const maxEdit = n + m;
  outer: for (let d = 1; d <= maxEdit; d++) {
    const prev = rows[d - 1];
    const row = new Int32Array(d + 1);
    let k = -d;
    for (let j = 0; j <= d; j++, k += 2) {
      const xpDel = j > 0 ? prev[j - 1] : -1;
      const xpIns = j < d ? prev[j] : -1;
      const yIns = xpIns - (k + 1);
      let xx = -1;
      if (xpDel >= 0 && xpDel < n && (xpIns < 0 || yIns >= m || xpDel >= xpIns - 1)) xx = xpDel + 1;
      else if (xpIns >= 0 && yIns < m) xx = xpIns;
      if (xx < 0) {
        row[j] = -1;
      } else {
        let y = xx - k;
        while (xx < n && y < m && a[xx] === b[y]) { xx++; y++; }
        row[j] = xx;
        if (xx >= n && y >= m) { D = d; finalK = k; break outer; }
      }
    }
    rows.push(row);
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  const rev = [];
  let cx = n;
  let ck = finalK;
  for (let d = D; d >= 1; d--) {
    const prev = rows[d - 1];
    const j = (ck + d) >> 1;
    let canDel = false;
    let canIns = false;
    let byDel = -2;
    let byIns = -2;
    if (j > 0) {
      const xp = prev[j - 1];
      if (xp >= 0 && xp < n) { canDel = true; byDel = xp; }
    }
    if (j < d) {
      const xp = prev[j];
      if (xp >= 0 && xp - (ck + 1) < m) { canIns = true; byIns = xp - 1; }
    }
    let xPrev;
    let isDel;
    if (canDel && (!canIns || byDel >= byIns)) { xPrev = prev[j - 1] + 1; isDel = true; }
    else if (canIns) { xPrev = prev[j]; isDel = false; }
    else throw new Error('makefun-diff: the backtrack lost its path');
    const snake = cx - xPrev;
    if (snake > 0) rev.push({ kind: KEEP, count: snake });
    rev.push({ kind: isDel ? DELETE : INSERT, count: 1 });
    ck = isDel ? ck - 1 : ck + 1;
    cx = isDel ? prev[j - 1] : prev[j];
  }
  const s0 = rows[0][0];
  if (s0 > 0) rev.push({ kind: KEEP, count: s0 });
  rev.reverse();
  const runs = [];
  for (const r of rev) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === r.kind) last.count += r.count;
    else runs.push({ kind: r.kind, count: r.count });
  }
  return runs;
}

function runJS(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldText = input.old;
  const newText = input.new;
  const sa = scanLines(oldText);
  const sb = scanLines(newText);
  const h1a = sa.h1;
  const h2a = sa.h2;
  const offA = sa.off;
  const h1b = sb.h1;
  const h2b = sb.h2;
  const offB = sb.off;
  const n = sa.n;
  const m = sb.n;
  let prefix = 0;
  while (prefix < n && prefix < m && h1a[prefix] === h1b[prefix] && h2a[prefix] === h2b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && h1a[n - 1 - suffix] === h1b[m - 1 - suffix] && h2a[n - 1 - suffix] === h2b[m - 1 - suffix]) suffix++;

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  const nn = n - prefix - suffix;
  const mm = m - prefix - suffix;

  // --- counting table over the middle slices (open addressing) ---
  const CAP = 65536;
  const MASK = CAP - 1;
  const tH1 = new Int32Array(CAP);
  const tH2 = new Int32Array(CAP);
  const tCA = new Int32Array(CAP);
  const tCB = new Int32Array(CAP);
  const tPosB = new Int32Array(CAP).fill(-1);
  const occ = new Uint8Array(CAP);
  const slotA = new Int32Array(nn);
  const slotB = new Int32Array(mm);
  for (let i = 0; i < nn; i++) {
    const x = h1a[prefix + i];
    const y = h2a[prefix + i];
    let s = (x ^ y) & MASK;
    while (occ[s] !== 0 && (tH1[s] !== x || tH2[s] !== y)) s = (s + 1) & MASK;
    if (occ[s] === 0) { occ[s] = 1; tH1[s] = x; tH2[s] = y; }
    tCA[s]++;
    slotA[i] = s;
  }
  for (let j = 0; j < mm; j++) {
    const x = h1b[prefix + j];
    const y = h2b[prefix + j];
    let s = (x ^ y) & MASK;
    while (occ[s] !== 0 && (tH1[s] !== x || tH2[s] !== y)) s = (s + 1) & MASK;
    if (occ[s] === 0) { occ[s] = 1; tH1[s] = x; tH2[s] = y; }
    if (tCB[s] === 0) tPosB[s] = j;
    tCB[s]++;
    slotB[j] = s;
  }
  // Repeated flag per slot (used by the drop check).
  const rep = new Uint8Array(CAP);
  for (let s = 0; s < CAP; s++) if (occ[s] !== 0 && (tCA[s] > 1 || tCB[s] > 1)) rep[s] = 1;

  // --- anchors: lines occurring exactly once in each middle slice ---
  const seqJ = [];
  const seqI = [];
  for (let i = 0; i < nn; i++) {
    const s = slotA[i];
    if (tCA[s] === 1 && tCB[s] === 1) { seqI.push(i); seqJ.push(tPosB[s]); }
  }
  const U = seqJ.length;
  let anchorsI = null;
  let anchorsJ = null;
  if (U > 0) {
    // LIS lengths starting at each p: patience on reversed values.
    const tails = new Int32Array(U);
    let tlen = 0;
    const lenArr = new Int32Array(U);
    for (let p = U - 1; p >= 0; p--) {
      const x = -seqJ[p];
      let lo = 0;
      let hi = tlen;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (tails[mid] < x) lo = mid + 1;
        else hi = mid;
      }
      tails[lo] = x;
      if (lo === tlen) tlen++;
      lenArr[p] = lo + 1;
    }
    // Earliest reconstruction: single forward scan.
    anchorsI = [];
    anchorsJ = [];
    let need = tlen;
    let lastJ = -1;
    for (let p = 0; p < U && need > 0; p++) {
      if (lenArr[p] === need && seqJ[p] > lastJ) {
        anchorsI.push(seqI[p]);
        anchorsJ.push(seqJ[p]);
        lastJ = seqJ[p];
        need--;
      }
    }
  }

  if (anchorsI !== null && anchorsI.length > 0) {
    // Drop anchors whose order relative to a nearby repeated line differs
    // between the texts (greedy keeps the repeated line, LIS keeps the
    // unique one). Window +-20 covers insertions and short moved blocks.
    // mark[slot] packs stamp<<2 | mask (bit1: repeated line before j in b,
    // bit2: after j in b). The anchor itself is unique, so it is never
    // marked and needs no skip check.
    const keep = [];
    const W = 20;
    const mark = new Int32Array(CAP);
    for (let k = 0; k < anchorsI.length; k++) {
      const i = anchorsI[k];
      const j = anchorsJ[k];
      let suspect = false;
      const stamp = k + 1;
      const bLo = j - W < 0 ? 0 : j - W;
      const bHi = j + W + 1 > mm ? mm : j + W + 1;
      for (let q = bLo; q < j; q++) {
        const r = slotB[q];
        if (rep[r] === 0) continue;
        const v = mark[r];
        if ((v >> 2) !== stamp) mark[r] = (stamp << 2) | 1;
        else mark[r] = v | 1;
      }
      for (let q = j + 1; q < bHi; q++) {
        const r = slotB[q];
        if (rep[r] === 0) continue;
        const v = mark[r];
        if ((v >> 2) !== stamp) mark[r] = (stamp << 2) | 2;
        else mark[r] = v | 2;
      }
      const aLo = i - W < 0 ? 0 : i - W;
      const aHi = i + W + 1 > nn ? nn : i + W + 1;
      for (let p = aLo; p < i && !suspect; p++) {
        const r = slotA[p];
        if (rep[r] === 0) continue;
        const v = mark[r];
        if ((v >> 2) === stamp && (v & 2) !== 0) suspect = true;
      }
      for (let p = i + 1; p < aHi && !suspect; p++) {
        const r = slotA[p];
        if (rep[r] === 0) continue;
        const v = mark[r];
        if ((v >> 2) === stamp && (v & 1) !== 0) suspect = true;
      }
      if (!suspect) keep.push(k);
    }
    anchorsI = keep.map((k) => anchorsI[k]);
    anchorsJ = keep.map((k) => anchorsJ[k]);
    let ai = 0;
    let bj = 0;
    const K = anchorsI.length;
    for (let k = 0; k <= K; k++) {
      const ei = k < K ? anchorsI[k] : nn;
      const ej = k < K ? anchorsJ[k] : mm;
      if (ei > ai || ej > bj) {
        runs.push(...editRuns(slotA.subarray(ai, ei), slotB.subarray(bj, ej), ei - ai, ej - bj));
      }
      if (k < K) {
        runs.push({ kind: KEEP, count: 1 });
        ai = ei + 1;
        bj = ej + 1;
      }
    }
  } else {
    runs.push(...editRuns(slotA, slotB, nn, mm));
  }
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const oldEndsNL = oldText.endsWith('\n');
  const newEndsNL = newText.endsWith('\n');
  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) {
        const line = oldText.slice(offA[at], offA[at + 1]);
        if (at === n - 1 && !oldEndsNL) out.push(KEEP, line, '\n%\n');
        else out.push(KEEP, line);
      }
      for (let i = 0; i < c.dels; i++) {
        const line = oldText.slice(offA[c.o + i], offA[c.o + i + 1]);
        if (c.o + i === n - 1 && !oldEndsNL) out.push(DELETE, line, '\n%\n');
        else out.push(DELETE, line);
      }
      for (let i = 0; i < c.ins; i++) {
        const line = newText.slice(offB[c.p + i], offB[c.p + i + 1]);
        if (c.p + i === m - 1 && !newEndsNL) out.push(INSERT, line, '\n%\n');
        else out.push(INSERT, line);
      }
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) {
      const line = oldText.slice(offA[at], offA[at + 1]);
      if (at === n - 1 && !oldEndsNL) out.push(KEEP, line, '\n%\n');
      else out.push(KEEP, line);
    }
  }
  return out.join('');
}
