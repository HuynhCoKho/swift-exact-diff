/** Exact makefun-diff/1 patches using a numeric Myers frontier and sparse keep history. */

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

// Only kept segments need a history: the patch orders the edits between them
// as deletions then insertions. Frontier endpoints still follow exact Myers.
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
  const offset = n + m + 1;
  const frontier = new Int32Array(2 * offset + 1);
  frontier.fill(-1);
  const heads = new Int32Array(frontier.length);
  frontier[offset] = 0;
  // Packed [old start, new start, length, previous head]. Zero is no head;
  // other heads are one plus their offset into this array.
  const keeps = [];
  let finalHead = 0;
  search: for (let d = 1; d <= n + m; d++) {
    for (let k = -d; k <= d; k += 2) {
      const at = offset + k;
      const removed = frontier[at - 1];
      const added = frontier[at + 1];
      const dx = removed >= 0 && removed < n ? removed + 1 : -1;
      const ix = added >= 0 && added - k <= m ? added : -1;
      const deletion = dx >= ix;
      let x = deletion ? dx : ix;
      if (x < 0) { frontier[at] = -1; continue; }
      let y = x - k;
      const start = x;
      let head = heads[deletion ? at - 1 : at + 1];
      while (x < n && y < m && oldTokens[tokenOffset + x] === newTokens[tokenOffset + y]) { x++; y++; }
      if (x > start) {
        const nextHead = keeps.length + 1;
        keeps.push(start, start - k, x - start, head);
        head = nextHead;
      }
      frontier[at] = x;
      heads[at] = head;
      if (x === n && y === m) { finalHead = head; break search; }
    }
  }
  const chain = [];
  for (let head = finalHead; head; head = keeps[head + 2]) chain.push(head - 1);
  const runs = [];
  let x = 0;
  let y = 0;
  for (let i = chain.length - 1; i >= 0; i--) {
    const at = chain[i];
    const oldStart = keeps[at];
    const newStart = keeps[at + 1];
    const length = keeps[at + 2];
    if (oldStart > x) runs.push(['-', oldStart - x]);
    if (newStart > y) runs.push(['+', newStart - y]);
    runs.push(['=', length]);
    x = oldStart + length;
    y = newStart + length;
  }
  if (x < n) runs.push(['-', n - x]);
  if (y < m) runs.push(['+', m - y]);
  return runs;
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
