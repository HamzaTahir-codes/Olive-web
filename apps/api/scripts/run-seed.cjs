#!/usr/bin/env node
// Runs the idempotent seed: from TypeScript source with tsx in dev, or the compiled dist/seed.js
// in the runtime image (which ships no src/).
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
let args;
let hasTsx = false;
try {
  require.resolve('tsx', { paths: [root] });
  hasTsx = true;
} catch {
  hasTsx = false;
}
if (hasTsx && fs.existsSync(path.join(root, 'src', 'seed.ts'))) {
  args = ['--import', 'tsx', path.join(root, 'prisma', 'seed.ts')];
} else {
  args = [path.join(root, 'dist', 'seed.js')];
}
const r = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: root, env: process.env });
process.exit(r.status ?? 1);
