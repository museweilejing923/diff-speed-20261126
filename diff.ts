// diff.ts — AssemblyScript port of solve-vD (hash-anchor split Myers).
// Raw memory only: no AS heap, no imports. Exports memory + run().
// JS provides: old/new text bytes, output region, workspace.
// run(oldPtr, oldLen, newPtr, newLen, outPtr, workPtr): i32 -> outLen, or <0 on error.

const KEEP: i32 = 61; // '='
const DELETE: i32 = 45; // '-'
const INSERT: i32 = 43; // '+'
const CONTEXT: i32 = 3;
const TABLE_CAP: i32 = 65536;
const TABLE_MASK: i32 = TABLE_CAP - 1;
// Tail masks: MASK_TABLE + r*16, r = tail bytes (1..15); last r bytes 0xFF.
const MASK_TABLE: StaticArray<u8> = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255];
const SCRATCH_CAP: i32 = 40 * 1024 * 1024;

const LIT_HEAD: StaticArray<u8> = [109, 97, 107, 101, 102, 117, 110, 45, 100, 105, 102, 102, 47, 49, 32, 111, 108, 100, 61]; // "makefun-diff/1 old="
const LIT_NEW: StaticArray<u8> = [32, 110, 101, 119, 61]; // " new="
const LIT_HUNKS: StaticArray<u8> = [32, 104, 117, 110, 107, 115, 61]; // " hunks="
const LIT_DEL: StaticArray<u8> = [32, 100, 101, 108, 101, 116, 101, 100, 61]; // " deleted="
const LIT_INS: StaticArray<u8> = [32, 105, 110, 115, 101, 114, 116, 101, 100, 61]; // " inserted="
const LIT_AT: StaticArray<u8> = [64, 32]; // "@ "
const LIT_SP: StaticArray<u8> = [32]; // " "

var bump: usize = 0;

function alloc(bytes: i32): usize {
  const p: usize = bump;
  bump += ((bytes + 3) & ~3) as usize;
  return p;
}

function writeLit(out: usize, lit: StaticArray<u8>): usize {
  const n: i32 = lit.length;
  memory.copy(out, changetype<usize>(lit), n as usize);
  return out + (n as usize);
}

function writeInt(out: usize, v: i32): usize {
  if (v == 0) {
    store<u8>(out, 48);
    return out + 1;
  }
  let digits: i32 = 0;
  let t: i32 = v;
  while (t > 0) {
    digits++;
    t = t / 10;
  }
  let p: usize = out + (digits as usize);
  let x: i32 = v;
  while (x > 0) {
    p -= 1;
    store<u8>(p, (48 + (x % 10)) as u8);
    x = x / 10;
  }
  return out + (digits as usize);
}

function hashPrefix32(textPtr: usize, start: i32, end: i32, MULC: v128): i64 {
  let acc: v128 = v128.splat<i64>(0);
  const len: i32 = end - start;
  const hLen: i32 = len < 32 ? len : 32;
  let p: i32 = start;
  const full: i32 = hLen >> 4;
  for (let c: i32 = 0; c < full; c++) {
    const ch: v128 = v128.load(textPtr + (p as usize));
    acc = v128.xor(i64x2.mul(acc, MULC), ch);
    p += 16;
  }
  const r: i32 = hLen & 15;
  if (r != 0) {
    const ch: v128 = v128.load(textPtr + ((start + hLen - 16) as usize));
    const mask: v128 = v128.load(changetype<usize>(MASK_TABLE) + ((r << 4) as usize));
    acc = v128.xor(i64x2.mul(acc, MULC), v128.and(ch, mask));
  }
  let hh: i64 = i64x2.extract_lane(acc, 0) ^ i64x2.extract_lane(acc, 1);
  if (len > 32) hh ^= (len as i64) * 0x9E3779B97F4A7C15;
  return hh;
}

function scanLines(textPtr: usize, textLen: i32, h: usize, off: usize, cap: i32): i32 {
  const MULC: v128 = i64x2.splat(0x9E3779B97F4A7C15);
  if (textLen == 0) { store<i32>(off, 0); return 0; }
  store<i32>(off, 0);
  let n: i32 = 1;
  let lineStart: i32 = 0;
  const splat10: v128 = i8x16.splat(10);
  let i: i32 = 0;
  // Local hash helper state, inlined per completed line.
  while (i + 16 <= textLen) {
    const chunk: v128 = v128.load(textPtr + (i as usize));
    let m: i32 = i8x16.bitmask(i8x16.eq(chunk, splat10));
    while (m != 0) {
      const b: i32 = ctz(m);
      const lineEnd: i32 = i + b + 1;
      // Hash the completed line [lineStart, lineEnd) with SIMD.
      if (n - 1 >= cap) return -1;
      store<i64>(h + (((n - 1) << 3) as usize), hashPrefix32(textPtr, lineStart, lineEnd, MULC));
      if (lineEnd < textLen) {
        if (n >= cap) return -1;
        store<i32>(off + ((n << 2) as usize), lineEnd);
        n++;
      }
      lineStart = lineEnd;
      m &= m - 1;
    }
    i += 16;
  }
  // Tail: remaining <16 bytes, scalar scan for newlines.
  for (let k: i32 = i; k < textLen; k++) {
    if (load<u8>(textPtr + (k as usize)) == 10) {
      const lineEnd: i32 = k + 1;
      if (n - 1 >= cap) return -1;
      store<i64>(h + (((n - 1) << 3) as usize), hashPrefix32(textPtr, lineStart, lineEnd, MULC));
      if (lineEnd < textLen) {
        if (n >= cap) return -1;
        store<i32>(off + ((n << 2) as usize), lineEnd);
        n++;
      }
      lineStart = lineEnd;
    }
  }
  // Last line (no trailing newline), if any.
  if (lineStart < textLen) {
    const lineEnd: i32 = textLen;
    if (n - 1 >= cap) return -1;
    store<i64>(h + (((n - 1) << 3) as usize), hashPrefix32(textPtr, lineStart, lineEnd, MULC));
  }
  store<i32>(off + ((n << 2) as usize), textLen);
  return n;
}

function pushRun(runsPtr: usize, runCount: i32, kind: i32, count: i32): i32 {
  if (runCount > 0) {
    const lastKind: i32 = load<i32>(runsPtr + (((runCount - 1) * 8) as usize));
    if (lastKind == kind) {
      const lastCnt: i32 = load<i32>(runsPtr + (((runCount - 1) * 8 + 4) as usize));
      store<i32>(runsPtr + (((runCount - 1) * 8 + 4) as usize), lastCnt + count);
      return runCount;
    }
  }
  store<i32>(runsPtr + ((runCount * 8) as usize), kind);
  store<i32>(runsPtr + ((runCount * 8 + 4) as usize), count);
  return runCount + 1;
}

function storeRun(buf: usize, idx: i32, kind: i32, count: i32): void {
  store<i32>(buf + ((idx * 8) as usize), kind);
  store<i32>(buf + ((idx * 8 + 4) as usize), count);
}

// Exact greedy Myers on integer ids. Appends merged runs to runsPtr.
// rows live in scratch (row d at scratch + d*(d+1)/2*4). Returns new runCount, or -1 on scratch overflow.
function editRuns(aPtr: usize, bPtr: usize, n: i32, m: i32, scratch: usize, scratchCap: i32, runsPtr: usize, runCount: i32): i32 {
  let x: i32 = 0;
  while (x < n && x < m && load<i32>(aPtr + ((x << 2) as usize)) == load<i32>(bPtr + ((x << 2) as usize))) x++;
  store<i32>(scratch, x);
  if (x == n && x == m) {
    if (x > 0) return pushRun(runsPtr, runCount, KEEP, x);
    return runCount;
  }
  let D: i32 = -1;
  let finalK: i32 = 0;
  const maxEdit: i32 = n + m;
  let d: i32 = 1;
  let found: bool = false;
  while (d <= maxEdit && !found) {
    const rowBytes: i32 = (d * (d + 1) / 2 + (d + 1)) * 4;
    if (rowBytes > scratchCap) return -1;
    const rowOff: usize = scratch + (((d * (d + 1) / 2) << 2) as usize);
    const prevOff: usize = scratch + ((((d - 1) * d / 2) << 2) as usize);
    let k: i32 = -d;
    for (let j: i32 = 0; j <= d; j++, k += 2) {
      const xpDel: i32 = j > 0 ? load<i32>(prevOff + (((j - 1) << 2) as usize)) : -1;
      const xpIns: i32 = j < d ? load<i32>(prevOff + ((j << 2) as usize)) : -1;
      const yIns: i32 = xpIns - (k + 1);
      let xx: i32 = -1;
      if (xpDel >= 0 && xpDel < n && (xpIns < 0 || yIns >= m || xpDel >= xpIns - 1)) xx = xpDel + 1;
      else if (xpIns >= 0 && yIns < m) xx = xpIns;
      if (xx < 0) {
        store<i32>(rowOff + ((j << 2) as usize), -1);
      } else {
        let y: i32 = xx - k;
        while (xx < n && y < m && load<i32>(aPtr + ((xx << 2) as usize)) == load<i32>(bPtr + ((y << 2) as usize))) {
          xx++;
          y++;
        }
        store<i32>(rowOff + ((j << 2) as usize), xx);
        if (xx >= n && y >= m) {
          D = d;
          finalK = k;
          found = true;
          break;
        }
      }
    }
    d++;
  }
  if (D < 0) return -1;
  const rowsBytes: i32 = ((D + 1) * (D + 2) / 2) * 4;
  const tempPtr: usize = scratch + (rowsBytes as usize);
  const tempCap: i32 = scratchCap - rowsBytes;
  if ((2 * D + 1) * 8 > tempCap) return -1;
  let cx: i32 = n;
  let ck: i32 = finalK;
  let rc: i32 = 0;
  for (let dd: i32 = D; dd >= 1; dd--) {
    const prevOff: usize = scratch + ((((dd - 1) * dd / 2) << 2) as usize);
    const j: i32 = (ck + dd) >> 1;
    let canDel: bool = false;
    let canIns: bool = false;
    let byDel: i32 = -2;
    let byIns: i32 = -2;
    if (j > 0) {
      const xp: i32 = load<i32>(prevOff + (((j - 1) << 2) as usize));
      if (xp >= 0 && xp < n) {
        canDel = true;
        byDel = xp;
      }
    }
    if (j < dd) {
      const xp: i32 = load<i32>(prevOff + ((j << 2) as usize));
      if (xp >= 0 && xp - (ck + 1) < m) {
        canIns = true;
        byIns = xp - 1;
      }
    }
    let xPrev: i32;
    let isDel: bool;
    if (canDel && (!canIns || byDel >= byIns)) {
      xPrev = load<i32>(prevOff + (((j - 1) << 2) as usize)) + 1;
      isDel = true;
    } else if (canIns) {
      xPrev = load<i32>(prevOff + ((j << 2) as usize));
      isDel = false;
    } else {
      return -1;
    }
    const snake: i32 = cx - xPrev;
    if (snake > 0) {
      storeRun(tempPtr, rc, KEEP, snake);
      rc++;
    }
    storeRun(tempPtr, rc, isDel ? DELETE : INSERT, 1);
    rc++;
    ck = isDel ? ck - 1 : ck + 1;
    cx = isDel ? load<i32>(prevOff + (((j - 1) << 2) as usize)) : load<i32>(prevOff + ((j << 2) as usize));
  }
  const s0: i32 = load<i32>(scratch);
  if (s0 > 0) {
    storeRun(tempPtr, rc, KEEP, s0);
    rc++;
  }
  let idx: i32 = rc - 1;
  let rc2: i32 = runCount;
  while (idx >= 0) {
    const kind: i32 = load<i32>(tempPtr + ((idx * 8) as usize));
    const cnt: i32 = load<i32>(tempPtr + ((idx * 8 + 4) as usize));
    rc2 = pushRun(runsPtr, rc2, kind, cnt);
    idx--;
  }
  return rc2;
}

function writeLine(out: usize, textPtr: usize, off: usize, idx: i32, op: i32, totalLines: i32, endsNL: bool): usize {
  store<u8>(out, op as u8);
  out += 1;
  const s: i32 = load<i32>(off + ((idx << 2) as usize));
  const e: i32 = load<i32>(off + (((idx + 1) << 2) as usize));
  memory.copy(out, textPtr + (s as usize), (e - s) as usize);
  out += (e - s) as usize;
  if (idx == totalLines - 1 && !endsNL) {
    store<u8>(out, 10);
    out += 1;
    store<u8>(out, 37);
    out += 1;
    store<u8>(out, 10);
    out += 1;
  }
  return out;
}

export function run(oldPtr: usize, oldLen: i32, newPtr: usize, newLen: i32, outPtr: usize, workPtr: usize, stopPhase: i32): i32 {
  bump = workPtr;
  const capA: i32 = (oldLen >> 3) + 1024;
  const capB: i32 = (newLen >> 3) + 1024;
  const hA: usize = alloc(capA * 8);
  const offA: usize = alloc((capA + 1) * 4);
  const hB: usize = alloc(capB * 8);
  const offB: usize = alloc((capB + 1) * 4);
  const n: i32 = scanLines(oldPtr, oldLen, hA, offA, capA);
  if (n < 0) return -1;
  const m: i32 = scanLines(newPtr, newLen, hB, offB, capB);
  if (m < 0) return -1;
  let prefix: i32 = 0;
  while (prefix < n && prefix < m && load<i64>(hA + ((prefix << 3) as usize)) == load<i64>(hB + ((prefix << 3) as usize))) prefix++;
  let suffix: i32 = 0;
  while (suffix < n - prefix && suffix < m - prefix && load<i64>(hA + (((n - 1 - suffix) << 3) as usize)) == load<i64>(hB + (((m - 1 - suffix) << 3) as usize))) suffix++;
  const nn: i32 = n - prefix - suffix;
  const mm: i32 = m - prefix - suffix;
  if (stopPhase == 1) return 0;
  const runsPtr: usize = alloc((2 * (nn + mm) + 1024) * 8);
  let runCount: i32 = 0;
  if (prefix > 0) runCount = pushRun(runsPtr, runCount, KEEP, prefix);
  const tH: usize = alloc(TABLE_CAP * 8);
  const tCA: usize = alloc(TABLE_CAP * 4);
  const tCB: usize = alloc(TABLE_CAP * 4);
  const tPosB: usize = alloc(TABLE_CAP * 4);
  const occ: usize = alloc(TABLE_CAP);
  memory.fill(tH, 0, (TABLE_CAP * 8) as usize);
  memory.fill(tCA, 0, (TABLE_CAP * 4) as usize);
  memory.fill(tCB, 0, (TABLE_CAP * 4) as usize);
  memory.fill(tPosB, 0xff, (TABLE_CAP * 4) as usize);
  memory.fill(occ, 0, TABLE_CAP as usize);
  const slotA: usize = alloc(nn * 4);
  const slotB: usize = alloc(mm * 4);
  for (let i: i32 = 0; i < nn; i++) {
    const x: i64 = load<i64>(hA + (((prefix + i) << 3) as usize));
    let s: i32 = ((x ^ (x >> 32)) as i32) & TABLE_MASK;
    while (load<u8>(occ + (s as usize)) != 0 && load<i64>(tH + ((s << 3) as usize)) != x) s = (s + 1) & TABLE_MASK;
    if (load<u8>(occ + (s as usize)) == 0) {
      store<u8>(occ + (s as usize), 1);
      store<i64>(tH + ((s << 3) as usize), x);
    }
    const c: i32 = load<i32>(tCA + ((s << 2) as usize)) + 1;
    store<i32>(tCA + ((s << 2) as usize), c);
    store<i32>(slotA + ((i << 2) as usize), s);
  }
  for (let j: i32 = 0; j < mm; j++) {
    const x: i64 = load<i64>(hB + (((prefix + j) << 3) as usize));
    let s: i32 = ((x ^ (x >> 32)) as i32) & TABLE_MASK;
    while (load<u8>(occ + (s as usize)) != 0 && load<i64>(tH + ((s << 3) as usize)) != x) s = (s + 1) & TABLE_MASK;
    if (load<u8>(occ + (s as usize)) == 0) {
      store<u8>(occ + (s as usize), 1);
      store<i64>(tH + ((s << 3) as usize), x);
    }
    const c: i32 = load<i32>(tCB + ((s << 2) as usize));
    if (c == 0) store<i32>(tPosB + ((s << 2) as usize), j);
    store<i32>(tCB + ((s << 2) as usize), c + 1);
    store<i32>(slotB + ((j << 2) as usize), s);
  }
  if (stopPhase == 6) return 0;
  const seqI: usize = alloc(nn * 4);
  const seqJ: usize = alloc(nn * 4);
  let U: i32 = 0;
  for (let i: i32 = 0; i < nn; i++) {
    const s: i32 = load<i32>(slotA + ((i << 2) as usize));
    if (load<i32>(tCA + ((s << 2) as usize)) == 1 && load<i32>(tCB + ((s << 2) as usize)) == 1) {
      store<i32>(seqI + ((U << 2) as usize), i);
      store<i32>(seqJ + ((U << 2) as usize), load<i32>(tPosB + ((s << 2) as usize)));
      U++;
    }
  }
  const lenArr: usize = alloc(U * 4);
  const tails: usize = alloc(U * 4);
  let tlen: i32 = 0;
  let bestLen: i32 = 0;
  for (let p: i32 = U - 1; p >= 0; p--) {
    const x: i32 = -load<i32>(seqJ + ((p << 2) as usize));
    let lo: i32 = 0;
    let hi: i32 = tlen;
    while (lo < hi) {
      const mid: i32 = (lo + hi) >> 1;
      if (load<i32>(tails + ((mid << 2) as usize)) < x) lo = mid + 1;
      else hi = mid;
    }
    store<i32>(tails + ((lo << 2) as usize), x);
    if (lo == tlen) tlen++;
    store<i32>(lenArr + ((p << 2) as usize), lo + 1);
    if (lo + 1 > bestLen) bestLen = lo + 1;
  }
  const anchorsI: usize = alloc(U * 4);
  const anchorsJ: usize = alloc(U * 4);
  let K: i32 = 0;
  if (U > 0) {
    let need: i32 = bestLen;
    let lastJ: i32 = -1;
    for (let p: i32 = 0; p < U && need > 0; p++) {
      if (load<i32>(lenArr + ((p << 2) as usize)) == need && load<i32>(seqJ + ((p << 2) as usize)) > lastJ) {
        store<i32>(anchorsI + ((K << 2) as usize), load<i32>(seqI + ((p << 2) as usize)));
        store<i32>(anchorsJ + ((K << 2) as usize), load<i32>(seqJ + ((p << 2) as usize)));
        lastJ = load<i32>(seqJ + ((p << 2) as usize));
        need--;
        K++;
      }
    }
  }
  if (stopPhase == 2) return 0;
  const scratch: usize = bump;
  bump += SCRATCH_CAP as usize;
  if (K > 0) {
    const keepIdx: usize = alloc(K * 4);
    let keepCount: i32 = 0;
    const C: i32 = 3;
    for (let k: i32 = 0; k < K; k++) {
      const i: i32 = load<i32>(anchorsI + ((k << 2) as usize));
      const j: i32 = load<i32>(anchorsJ + ((k << 2) as usize));
      let ok: bool = true;
      for (let d: i32 = 1; d <= C && ok; d++) {
        const aBefore: bool = i - d >= 0;
        const bBefore: bool = j - d >= 0;
        if (aBefore != bBefore) { ok = false; break; }
        if (aBefore && load<i32>(slotA + (((i - d) << 2) as usize)) != load<i32>(slotB + (((j - d) << 2) as usize))) { ok = false; break; }
        const aAfter: bool = i + d < nn;
        const bAfter: bool = j + d < mm;
        if (aAfter != bAfter) { ok = false; break; }
        if (aAfter && load<i32>(slotA + (((i + d) << 2) as usize)) != load<i32>(slotB + (((j + d) << 2) as usize))) { ok = false; break; }
      }
      if (ok) {
        store<i32>(keepIdx + ((keepCount << 2) as usize), k);
        keepCount++;
      }
    }
    let ai: i32 = 0;
    let bj: i32 = 0;
    for (let kk: i32 = 0; kk <= keepCount; kk++) {
      const ki: i32 = kk < keepCount ? load<i32>(keepIdx + ((kk << 2) as usize)) : -1;
      const ei: i32 = kk < keepCount ? load<i32>(anchorsI + ((ki << 2) as usize)) : nn;
      const ej: i32 = kk < keepCount ? load<i32>(anchorsJ + ((ki << 2) as usize)) : mm;
      if (ei > ai || ej > bj) {
        if (ei == ai) runCount = pushRun(runsPtr, runCount, INSERT, ej - bj);
        else if (ej == bj) runCount = pushRun(runsPtr, runCount, DELETE, ei - ai);
        else {
          runCount = editRuns(slotA + ((ai << 2) as usize), slotB + ((bj << 2) as usize), ei - ai, ej - bj, scratch, SCRATCH_CAP, runsPtr, runCount);
          if (runCount < 0) return -2;
        }
      }
      if (kk < keepCount) {
        runCount = pushRun(runsPtr, runCount, KEEP, 1);
        ai = ei + 1;
        bj = ej + 1;
      }
    }
  } else {
    if (nn == 0 && mm > 0) runCount = pushRun(runsPtr, runCount, INSERT, mm);
    else if (mm == 0 && nn > 0) runCount = pushRun(runsPtr, runCount, DELETE, nn);
    else if (nn > 0 && mm > 0) {
      runCount = editRuns(slotA, slotB, nn, mm, scratch, SCRATCH_CAP, runsPtr, runCount);
      if (runCount < 0) return -2;
    }
  }
  if (suffix > 0) runCount = pushRun(runsPtr, runCount, KEEP, suffix);
  if (stopPhase == 3) return 0;
  const changesPtr: usize = alloc(runCount * 16);
  let changeCount: i32 = 0;
  let deleted: i32 = 0;
  let inserted: i32 = 0;
  let o: i32 = 0;
  let p: i32 = 0;
  for (let ri: i32 = 0; ri < runCount; ri++) {
    const kind: i32 = load<i32>(runsPtr + ((ri * 8) as usize));
    const cnt: i32 = load<i32>(runsPtr + ((ri * 8 + 4) as usize));
    if (kind == KEEP) {
      o += cnt;
      p += cnt;
      continue;
    }
    let cIdx: i32 = -1;
    if (changeCount > 0) {
      const lo: i32 = load<i32>(changesPtr + (((changeCount - 1) * 16) as usize));
      const lp: i32 = load<i32>(changesPtr + (((changeCount - 1) * 16 + 4) as usize));
      const ld: i32 = load<i32>(changesPtr + (((changeCount - 1) * 16 + 8) as usize));
      const li: i32 = load<i32>(changesPtr + (((changeCount - 1) * 16 + 12) as usize));
      if (lo + ld == o && lp + li == p) cIdx = changeCount - 1;
    }
    if (cIdx < 0) {
      cIdx = changeCount;
      store<i32>(changesPtr + ((cIdx * 16) as usize), o);
      store<i32>(changesPtr + ((cIdx * 16 + 4) as usize), p);
      store<i32>(changesPtr + ((cIdx * 16 + 8) as usize), 0);
      store<i32>(changesPtr + ((cIdx * 16 + 12) as usize), 0);
      changeCount++;
    }
    if (kind == DELETE) {
      const d: i32 = load<i32>(changesPtr + ((cIdx * 16 + 8) as usize));
      store<i32>(changesPtr + ((cIdx * 16 + 8) as usize), d + cnt);
      o += cnt;
      deleted += cnt;
    } else {
      const ii: i32 = load<i32>(changesPtr + ((cIdx * 16 + 12) as usize));
      store<i32>(changesPtr + ((cIdx * 16 + 12) as usize), ii + cnt);
      p += cnt;
      inserted += cnt;
    }
  }
  const hunksPtr: usize = alloc(changeCount * 8);
  let hunkCount: i32 = 0;
  for (let ci: i32 = 0; ci < changeCount; ci++) {
    const co: i32 = load<i32>(changesPtr + ((ci * 16) as usize));
    if (hunkCount > 0) {
      const lastStart: i32 = load<i32>(hunksPtr + (((hunkCount - 1) * 8) as usize));
      const lastCount: i32 = load<i32>(hunksPtr + (((hunkCount - 1) * 8 + 4) as usize));
      const prevIdx: i32 = lastStart + lastCount - 1;
      const prevO: i32 = load<i32>(changesPtr + ((prevIdx * 16) as usize));
      const prevDels: i32 = load<i32>(changesPtr + ((prevIdx * 16 + 8) as usize));
      if (co - (prevO + prevDels) <= 2 * CONTEXT) {
        store<i32>(hunksPtr + (((hunkCount - 1) * 8 + 4) as usize), lastCount + 1);
        continue;
      }
    }
    store<i32>(hunksPtr + ((hunkCount * 8) as usize), ci);
    store<i32>(hunksPtr + ((hunkCount * 8 + 4) as usize), 1);
    hunkCount++;
  }
  if (stopPhase == 4) return 0;
  let out: usize = outPtr;
  out = writeLit(out, LIT_HEAD);
  out = writeInt(out, n);
  out = writeLit(out, LIT_NEW);
  out = writeInt(out, m);
  out = writeLit(out, LIT_HUNKS);
  out = writeInt(out, hunkCount);
  out = writeLit(out, LIT_DEL);
  out = writeInt(out, deleted);
  out = writeLit(out, LIT_INS);
  out = writeInt(out, inserted);
  store<u8>(out, 10);
  out += 1;
  const oldEndsNL: bool = oldLen > 0 && load<u8>(oldPtr + ((oldLen - 1) as usize)) == 10;
  const newEndsNL: bool = newLen > 0 && load<u8>(newPtr + ((newLen - 1) as usize)) == 10;
  for (let hi: i32 = 0; hi < hunkCount; hi++) {
    const hStart: i32 = load<i32>(hunksPtr + ((hi * 8) as usize));
    const hCount: i32 = load<i32>(hunksPtr + ((hi * 8 + 4) as usize));
    const firstIdx: i32 = hStart;
    const lastIdx: i32 = hStart + hCount - 1;
    const firstO: i32 = load<i32>(changesPtr + ((firstIdx * 16) as usize));
    const firstP: i32 = load<i32>(changesPtr + ((firstIdx * 16 + 4) as usize));
    const lastO: i32 = load<i32>(changesPtr + ((lastIdx * 16) as usize));
    const lastDels: i32 = load<i32>(changesPtr + ((lastIdx * 16 + 8) as usize));
    const lastP: i32 = load<i32>(changesPtr + ((lastIdx * 16 + 4) as usize));
    const lastIns: i32 = load<i32>(changesPtr + ((lastIdx * 16 + 12) as usize));
    const oldStart: i32 = firstO - CONTEXT < 0 ? 0 : firstO - CONTEXT;
    const newStart: i32 = firstP - (firstO - oldStart);
    let after: i32 = CONTEXT;
    const rem: i32 = n - (lastO + lastDels);
    if (after > rem) after = rem;
    const oldEnd: i32 = lastO + lastDels + after;
    const newEnd: i32 = lastP + lastIns + after;
    out = writeLit(out, LIT_AT);
    out = writeInt(out, oldStart + 1);
    out = writeLit(out, LIT_SP);
    out = writeInt(out, oldEnd - oldStart);
    out = writeLit(out, LIT_SP);
    out = writeInt(out, newStart + 1);
    out = writeLit(out, LIT_SP);
    out = writeInt(out, newEnd - newStart);
    store<u8>(out, 10);
    out += 1;
    let at: i32 = oldStart;
    for (let ci: i32 = hStart; ci < hStart + hCount; ci++) {
      const co: i32 = load<i32>(changesPtr + ((ci * 16) as usize));
      const cp: i32 = load<i32>(changesPtr + ((ci * 16 + 4) as usize));
      const cd: i32 = load<i32>(changesPtr + ((ci * 16 + 8) as usize));
      const cins: i32 = load<i32>(changesPtr + ((ci * 16 + 12) as usize));
      for (; at < co; at++) {
        out = writeLine(out, oldPtr, offA, at, KEEP, n, oldEndsNL);
      }
      for (let i2: i32 = 0; i2 < cd; i2++) {
        out = writeLine(out, oldPtr, offA, co + i2, DELETE, n, oldEndsNL);
      }
      for (let i2: i32 = 0; i2 < cins; i2++) {
        out = writeLine(out, newPtr, offB, cp + i2, INSERT, m, newEndsNL);
      }
      at = co + cd;
    }
    for (; at < oldEnd; at++) {
      out = writeLine(out, oldPtr, offA, at, KEEP, n, oldEndsNL);
    }
  }
  return (out - outPtr) as i32;
}
