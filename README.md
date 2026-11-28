# Swift Exact Diff

[![make.fun](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/HuynhCoKho/swift-exact-diff/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/HuynhCoKho/swift-exact-diff/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A dependency-free implementation of the exact `makefun-diff 1.0.0` patch contract, built for [Diff two texts faster, 27 November 2026](https://make.fun/bounty/diff-speed-01-run-20261126).

## Run

Node **22.18+**; tested with **22.23.4**. Nothing to install.

```js
import { run } from './solve.js';
console.log(run({ old: 'hello\n', new: 'hello\nworld\n' }));
```

The contest runs `node /bot/main.ts`. The driver reads `/input/cases.json` (an array of `{id, input}`) and writes `/output/answers.json` (one patch string per case, in order). For a local run, set `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` to directories containing `cases.json` and receiving `answers.json` respectively, then run `node main.ts`. The output directory is created when necessary.

## Why it is faster

The algorithm retains the reference's prefix, then suffix trimming, greedy Myers search, deletion-on-equal-endpoint rule, and end boundaries. Lines retain their newline, CR and UTF-16 code units. There are no heuristic anchors or cross-case caches.

Large middles intern old lines to exact integer IDs. Unseen new lines share an ID that no old line has. The frontier is two numeric arrays: the furthest old position and a history pointer for each diagonal. Histories store only matched segments. Edits between successive matches are recovered from their coordinates and rendered as deletions followed by insertions, exactly as the patch grammar requires. This avoids a linked object for every search step and a full quadratic trace table.

Search time remains Myers's worst-case `O((N+M)D)`. Storage is `O(N+M+S)`, where `S` is the number of matched segments explored; `S` can still grow quadratically. This is an exact solver, not a bounded-time approximation.

## Verify

Download and unpack the [official kit](https://make.fun/c/diff-speed-01-run-20261126/kit) alongside this repository as `diff-speed-01-run-20261126-kit`, or set `MAKEFUN_KIT` to its absolute directory. The kit is used only by the tests and benchmark; production imports no external source.

```sh
node test.mjs /path/to/diff-speed-01-run-20261126-kit
node benchmark.mjs
```

The tests compare strings exactly with the official oracle: exhaustive pairs of short repeated-line texts, deterministic randomized Unicode/CRLF/bare-line inputs, hunk boundaries, all four published practice answers, and twelve independently seeded full-size cases from the public generator. Invalid inputs must throw `TypeError`. The large completely disjoint and identical cases are covered too.

The local benchmark alternates baseline/candidate order across nine rounds, each measurement in a fresh process. On Windows with Node 22.23.4, one recorded run measured median CPU **751,000 us** for the baseline and **281,000 us** for this implementation (**2.67x**). Every sample's output SHA-256 matched. These are local CPU measurements, not official Linux-container timings, a ranking or a reward claim.

MIT; upstream attribution is in `NOTICE`. Build transcripts are exported separately with the official Make.fun CLI and kept out of this repository.
