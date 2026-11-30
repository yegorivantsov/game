'use strict';
// Strict balance gate (dependency-free): `npm run sim:balance` runs worlds 1..15 one after another at
// `node tools/sim.js --world N --runs 300 --check` (tolerance 0: every band exact, hits-to-kill and grind included),
// prints each world's result as it finishes and exits 1 when any world fails. About 7 minutes; this is the acceptance
// gate for number changes. Extra arguments (for example `--seed-offset 1000 --tolerance 3`) are passed on to every world.
const { spawnSync } = require('child_process');
const path = require('path');

const SIM = path.join(__dirname, 'sim.js');
const WORLDS = require('../js/data.js').WORLDS.length;
const extra = process.argv.slice(2);
const started = Date.now();
const failed = [];
for (let world = 1; world <= WORLDS; world++) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [SIM, '--world', String(world), '--runs', '300', '--check', ...extra], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const lines = out.split('\n');
  const pick = (re) => (lines.find((l) => re.test(l)) || '').trim();
  const verdictLine = pick(/^CHECK (OK|FAILED)/) || 'no verdict';
  console.log(`World ${world}: exit ${r.status}  ${pick(/^median win rate/)}  ${pick(/^boss fight avg/).replace(/ \(.*$/, '')}  ${pick(/^grind problems/)}  [${Math.round((Date.now() - t0) / 1000)} s]`);
  console.log(`  ${verdictLine}`);
  if (r.status !== 0) {
    failed.push(world);
    const at = lines.findIndex((l) => /^CHECK FAILED/.test(l));
    if (at < 0) console.log(out.slice(-500)); // a crash or a usage error, not a band failure
    else for (const l of lines.slice(at + 1)) if (l.trim()) console.log(`  ${l.trim()}`);
  }
}
console.log(`\nsim:balance ${failed.length ? `FAILED for world(s) ${failed.join(', ')}` : 'OK: all 15 worlds'} (elapsed ${Math.round((Date.now() - started) / 1000)} s)`);
process.exitCode = failed.length ? 1 : 0;
