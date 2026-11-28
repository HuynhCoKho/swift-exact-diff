import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { run } from './solve.js';

// The oracle is the official kit, supplied externally, never a production dependency.
const kit = resolve(process.env.MAKEFUN_KIT ?? process.argv[2] ?? '../diff-speed-01-run-20261126-kit');
const { diffPatch: oracle } = await import(pathToFileURL(resolve(kit, 'baselines/makefun-diff/vendor/makefun-diff/index.js')).href);
let checked = 0;
function check(old, text) {
  const input = { old, new: text };
  assert.equal(run(input), oracle(input), JSON.stringify(input));
  checked++;
}
const texts = [''];
for (let length = 1; length <= 6; length++) {
  for (let mask = 0; mask < 2 ** length; mask++) {
    const s = Array.from({ length }, (_, i) => mask & (1 << i) ? 'a\n' : 'b\n').join('');
    texts.push(s, s.slice(0, -1));
  }
}
for (const a of texts) for (const b of texts) check(a, b);
let state = 0xc0ffee;
function random(n) { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) % n; }
const words = ['\n', 'a\n', 'b\r\n', 'x\r', '\u0000\n', 'Việt Nam\n', '😀\n', '\ud800\n', '%\n', '@\n'];
for (let i = 0; i < 10000; i++) {
  const a = Array.from({ length: random(35) }, () => words[random(words.length)]).join('');
  const b = Array.from({ length: random(35) }, () => words[random(words.length)]).join('');
  check(a, b);
}
for (const gap of [0, 1, 3, 5, 6, 7, 8, 20]) {
  const middle = 'keep\n'.repeat(gap);
  check('before\na\n' + middle + 'b\nafter\n', 'before\nx\n' + middle + 'y\nafter\n');
}
// The large-middle integer path also needs adversarial repeated/Unicode cases.
for (let i = 0; i < 128; i++) {
  const a = Array.from({ length: 130 + random(30) }, () => words[random(words.length)]).join('');
  const b = Array.from({ length: 130 + random(30) }, () => words[random(words.length)]).join('');
  check(a, b);
}
for (const invalid of [null, 0, '', {}, { old: '', new: null }]) assert.throws(() => run(invalid), TypeError);
const cases = JSON.parse(readFileSync(resolve(kit, 'practice/input/cases.json'), 'utf8'));
const expected = JSON.parse(readFileSync(resolve(kit, 'practice/reference/expected.json'), 'utf8'));
console.log(JSON.stringify({ small_cases_passed: checked, practice_expected_shape: Object.keys(expected).slice(0, 5) }));
for (let i = 0; i < cases.length; i++) {
  const actual = run(cases[i].input);
  assert.equal(actual, oracle(cases[i].input), cases[i].id);
  assert.equal(actual, expected.cases[i].output, 'published reference ' + cases[i].id);
  console.log(JSON.stringify({ practice_case: cases[i].id, passed: true, output_chars: actual.length }));
}
// Independent seeds exercise the same published distribution beyond practice.
const { streamFor } = await import(pathToFileURL(resolve(kit, 'program/generator/rng.ts')).href);
const { generate } = await import(pathToFileURL(resolve(kit, 'program/generator/subject/diff-pairs.mjs')).href);
for (let i = 0; i < 12; i++) {
  const seed = createHash('sha256').update('swift-exact-diff-test-' + i).digest('hex');
  const input = generate(streamFor(seed, 'case', i), i);
  check(input.old, input.new);
  console.log(JSON.stringify({ generated_case: i, passed: true }));
}
check('old\n'.repeat(2000), 'new\n'.repeat(3000));
check('same\n'.repeat(10000), 'same\n'.repeat(10000));
console.log(JSON.stringify({ passed: true, cases: checked + cases.length }));
