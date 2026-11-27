// Fast drop-in for makefun-diff 1.0.0: the same patch, byte for byte, computed faster.
// Lines are interned to integer ids, Myers's greedy search runs on typed arrays with
// no allocation in its hot loop, and the V trace is kept whole for an exact backtrack.
// The rule (from the reference's header): the common prefix of lines is kept, then the
// common suffix of the lines left; between them Myers's greedy search from the first
// lines, the deletion winning ties, no move past either text's end, no pruned edge
// diagonal, every run of equal lines followed as far as it goes; the first path to
// reach both ends is the script.

const KEEP = '=';
const DELETE = '-';
const INSERT = '+';
const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;

/** Split text into lines (each with its "\n"; the last one without, when bare) and intern them to ids. */
function internLines(text, ids, pool, map) {
  let start = 0;
  const len = text.length;
  while (start < len) {
    const nl = text.indexOf('\n', start);
    const line = nl === -1 ? text.slice(start) : text.slice(start, nl + 1);
    let id = map.get(line);
    if (id === undefined) {
      id = pool.length;
      pool.push(line);
      map.set(line, id);
    }
    ids.push(id);
    start = nl === -1 ? len : nl + 1;
  }
}

/** The runs of the edit script of the middle slices (integer line ids), in order: [{ kind, count }]. */
function editRuns(a, b, n, m) {
  // V rows: rows[d][k + d] is the old lines consumed after d edits and the snake on
  // diagonal k, -1 where no path reaches that diagonal. The trace is kept whole for
  // the backtrack, so the script it rebuilds is the search's own.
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
    const prevLen = prev.length;
    const row = new Int32Array(2 * d + 1);
    let iDel = -2;
    let iIns = 0;
    let ki = 0;
    for (let k = -d; k <= d; k += 2) {
      // Each candidate read once: the deletion from diagonal k - 1, the insertion from k + 1.
      const xpDel = iDel >= 0 ? prev[iDel] : -1;
      const xpIns = iIns < prevLen ? prev[iIns] : -1;
      const yIns = xpIns - (k + 1);
      let xx = -1;
      // The deletion, when it reaches further into the old text (ties included), else the insertion.
      if (xpDel >= 0 && xpDel < n && (xpIns < 0 || yIns >= m || xpDel >= xpIns - 1)) xx = xpDel + 1;
      else if (xpIns >= 0 && yIns < m) xx = xpIns;
      if (xx < 0) {
        row[ki] = -1;
      } else {
        let y = xx - k;
        while (xx < n && y < m && a[xx] === b[y]) { xx++; y++; }
        row[ki] = xx;
        if (xx >= n && y >= m) { D = d; finalK = k; break outer; }
      }
      iDel += 2;
      iIns += 2;
      ki += 2;
    }
    rows.push(row);
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  // Backtrack from (n, m) on diagonal finalK, recomputing each step's choice from the trace.
  const rev = [];
  let cx = n;
  let ck = finalK;
  for (let d = D; d >= 1; d--) {
    const prev = rows[d - 1];
    const prevLen = prev.length;
    const iDel = ck + d - 2;
    const iIns = ck + d;
    let canDel = false;
    let canIns = false;
    let byDel = -2;
    let byIns = -2;
    if (iDel >= 0 && iDel < prevLen) {
      const xp = prev[iDel];
      if (xp >= 0 && xp < n) { canDel = true; byDel = xp; }
    }
    if (iIns >= 0 && iIns < prevLen) {
      const xp = prev[iIns];
      if (xp >= 0 && xp - (ck + 1) < m) { canIns = true; byIns = xp - 1; }
    }
    let xPrev;
    let isDel;
    if (canDel && (!canIns || byDel >= byIns)) { xPrev = prev[iDel] + 1; isDel = true; }
    else if (canIns) { xPrev = prev[iIns]; isDel = false; }
    else throw new Error('makefun-diff: the backtrack lost its path');
    const snake = cx - xPrev;
    if (snake > 0) rev.push({ kind: KEEP, count: snake });
    rev.push({ kind: isDel ? DELETE : INSERT, count: 1 });
    ck = isDel ? ck - 1 : ck + 1;
    cx = isDel ? prev[iDel] : prev[iIns];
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

/** A patch line's fragments: its op, the line, a newline and "%" when the line had none. */
function pushLine(out, op, line) {
  if (line.endsWith('\n')) out.push(op, line);
  else out.push(op, line, '\n%\n');
}

/** make.fun's own patch of input.old into input.new, as one string. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const pool = [];
  const map = new Map();
  const aIds = [];
  const bIds = [];
  internLines(input.old, aIds, pool, map);
  internLines(input.new, bIds, pool, map);
  const a = Int32Array.from(aIds);
  const b = Int32Array.from(bIds);
  const n = a.length;
  const m = b.length;
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  runs.push(...editRuns(a.subarray(prefix, n - suffix), b.subarray(prefix, m - suffix), n - prefix - suffix, m - prefix - suffix));
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept lines, at old line o and new line p.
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

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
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
      for (; at < c.o; at++) pushLine(out, KEEP, pool[a[at]]);
      for (let i = 0; i < c.dels; i++) pushLine(out, DELETE, pool[a[c.o + i]]);
      for (let i = 0; i < c.ins; i++) pushLine(out, INSERT, pool[b[c.p + i]]);
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) pushLine(out, KEEP, pool[a[at]]);
  }
  return out.join('');
}
