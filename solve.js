/** Exact makefun-diff/1 patches using a numeric Myers frontier and trace. */

function linesOf(text) {
  const lines = [];
  let start = 0;
  let end;
  while ((end = text.indexOf('\n', start)) !== -1) {
    lines.push(text.slice(start, end + 1));
    start = end + 1;
  }
  if (start < text.length) lines.push(text.slice(start));
  return lines;
}

// Counts consumed, with -1 denoting an unreachable diagonal. Each row's j
// represents k=-d+2*j. Store numeric endpoints instead of copying linked paths.
function middleRuns(a, b, prefix, oldEnd, newEnd) {
  const n = oldEnd - prefix;
  const m = newEnd - prefix;
  if (n === 0) return m ? [['+', m]] : [];
  if (m === 0) return [['-', n]];
  // Intern only old lines. All new lines absent from the old text can share
  // zero: no old token has that ID, so this loses no equality information.
  let oldTokens = a;
  let newTokens = b;
  let tokenOffset = prefix;
  if (n + m > 256) {
    const ids = new Map();
    oldTokens = new Int32Array(n);
    newTokens = new Int32Array(m);
    let next = 1;
    for (let i = 0; i < n; i++) {
      const line = a[prefix + i];
      let id = ids.get(line);
      if (id === undefined) { id = next++; ids.set(line, id); }
      oldTokens[i] = id;
    }
    let shared = false;
    for (let i = 0; i < m; i++) {
      const id = ids.get(b[prefix + i]) ?? 0;
      newTokens[i] = id;
      if (id) shared = true;
    }
    if (!shared) return [['-', n], ['+', m]];
    tokenOffset = 0;
  }
  const trace = [new Int32Array([0])];
  let distance = 0;
  search: for (let d = 1; d <= n + m; d++) {
    const prev = trace[d - 1];
    const row = new Int32Array(d + 1);
    trace.push(row);
    for (let j = 0, k = -d; j <= d; j++, k += 2) {
      const removed = j > 0 ? prev[j - 1] : -1;
      const added = j < d ? prev[j] : -1;
      const dx = removed >= 0 && removed < n ? removed + 1 : -1;
      const ix = added >= 0 && added - k <= m ? added : -1;
      let x = dx >= ix ? dx : ix;
      if (x < 0) { row[j] = -1; continue; }
      let y = x - k;
      while (x < n && y < m && oldTokens[tokenOffset + x] === newTokens[tokenOffset + y]) { x++; y++; }
      row[j] = x;
      if (x === n && y === m) { distance = d; break search; }
    }
  }
  const reversed = [];
  let x = n;
  let y = m;
  for (let d = distance; d > 0; d--) {
    const k = x - y;
    const j = (k + d) / 2;
    const prev = trace[d - 1];
    const removed = j > 0 ? prev[j - 1] : -1;
    const added = j < d ? prev[j] : -1;
    const dx = removed >= 0 && removed < n ? removed + 1 : -1;
    const ix = added >= 0 && added - k <= m ? added : -1;
    const deletion = dx >= ix;
    const beforeSnake = deletion ? dx : ix;
    const kept = x - beforeSnake;
    if (kept) reversed.push(['=', kept]);
    reversed.push([deletion ? '-' : '+', 1]);
    x = deletion ? removed : added;
    y = x - (deletion ? k - 1 : k + 1);
  }
  return reversed.reverse();
}

function written(op, line) {
  return line.charCodeAt(line.length - 1) === 10 ? op + line : op + line + '\n%\n';
}

/** One case only: no state or answers survive between calls. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = linesOf(input.old);
  const b = linesOf(input.new);
  const n = a.length;
  const m = b.length;
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - suffix - 1] === b[m - suffix - 1]) suffix++;
  const runs = middleRuns(a, b, prefix, n - suffix, m - suffix);
  const changes = [];
  let o = prefix;
  let p = prefix;
  let deleted = 0;
  let inserted = 0;
  for (const [kind, count] of runs) {
    if (kind === '=') { o += count; p += count; continue; }
    let change = changes[changes.length - 1];
    if (!change || change.o + change.dels !== o || change.p + change.ins !== p) {
      change = { o, p, dels: 0, ins: 0 };
      changes.push(change);
    }
    if (kind === '-') { change.dels += count; deleted += count; o += count; }
    else { change.ins += count; inserted += count; p += count; }
  }
  const hunks = [];
  for (const change of changes) {
    const last = hunks[hunks.length - 1];
    if (last && change.o - (last[last.length - 1].o + last[last.length - 1].dels) <= 6) last.push(change);
    else hunks.push([change]);
  }
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const hunk of hunks) {
    const first = hunk[0];
    const last = hunk[hunk.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - first.o + oldStart;
    const after = Math.min(3, n - last.o - last.dels);
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of hunk) {
      for (; at < c.o; at++) out.push(written('=', a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', a[at]));
  }
  return out.join('');
}
