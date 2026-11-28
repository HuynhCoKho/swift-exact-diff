import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setFlagsFromString } from 'node:v8';

const kit = resolve(process.env.MAKEFUN_KIT ?? '../diff-speed-01-run-20261126-kit');
if (process.argv[2] === '--worker') {
  setFlagsFromString('--no-incremental-marking');
  const target = process.argv[3];
  const modulePath = target === 'baseline' ? resolve(kit, 'baselines/makefun-diff/solve.js') : resolve('solve.js');
  const { run } = await import(pathToFileURL(modulePath).href);
  const cases = JSON.parse(readFileSync(resolve(kit, 'practice/input/cases.json'), 'utf8'));
  const cpu = process.cpuUsage();
  const wall = performance.now();
  const answers = cases.map(c => run(c.input));
  const encoded = JSON.stringify(answers);
  const used = process.cpuUsage(cpu);
  const elapsed = performance.now() - wall;
  console.log(JSON.stringify({ target, cpu_us: used.user + used.system, wall_ms: elapsed,
    output_sha256: createHash('sha256').update(encoded).digest('hex') }));
} else {
  const samples = [];
  for (let round = 0; round < 9; round++) {
    const order = round % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate'];
    for (const target of order) {
      const result = spawnSync(process.execPath, [import.meta.filename, '--worker', target], { encoding: 'utf8' });
      if (result.status !== 0) throw new Error(result.stderr || 'benchmark worker failed');
      const sample = { round, ...JSON.parse(result.stdout) };
      samples.push(sample);
      console.log(JSON.stringify(sample));
    }
  }
  if (new Set(samples.map(s => s.output_sha256)).size !== 1) throw new Error('benchmark outputs differ');
  function median(target) {
    return samples.filter(s => s.target === target).map(s => s.cpu_us).sort((a, b) => a - b)[4];
  }
  console.log(JSON.stringify({ runtime: process.version, platform: process.platform, baseline_median_cpu_us: median('baseline'),
    candidate_median_cpu_us: median('candidate'), local_cpu_speedup: median('baseline') / median('candidate'),
    caveat: 'Fresh-process local CPU samples; not the official one-CPU Linux timing heat.' }));
}
