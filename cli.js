#!/usr/bin/env node
/* node cli.js sketch.ino [--board uno|nano|mega|esp32]   Exit code 1 when there is an error-level finding. */
const fs = require('fs'), P = require('./engine.js'), a = process.argv.slice(2), i = a.indexOf('--board');
const files = a.filter((x, n) => !x.startsWith('--') && (i < 0 || n !== i + 1)); let failed = false;
if (!files.length) { console.log('Usage: node cli.js sketch.ino [--board uno|nano|mega|esp32]'); process.exit(2); }
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8'), b = i < 0 ? P.guessBoard(s) : a[i + 1]; if (!P.BOARDS[b]) { console.error('Unknown board: ' + b); process.exit(2); }
  const r = P.check(s, b); failed ||= r.counts.error > 0;
  console.log(`\n${f}\n${r.boardName}${i < 0 ? ' (guessed)' : ''}: ${r.counts.error} errors, ${r.counts.warning} warnings, ${r.counts.note} notes`);
  for (const x of r.findings) console.log(`  ${x.level.padEnd(7)} line ${x.line}: ${x.title}\n          ${x.why} ${x.fix}`);
  for (const u of r.unknown) console.log(`  skipped line ${u.line}: could not work out which pin "${u.expr}" is`);
}
process.exit(failed ? 1 : 0);
