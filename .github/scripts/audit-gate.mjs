#!/usr/bin/env node
// Fails when production dependencies have high/critical advisories that are not in
// .github/audit-allowlist.json (or whose allowlist entry has expired).
// Usage: node .github/scripts/audit-gate.mjs   (run from the repo root)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const allowlist = JSON.parse(readFileSync(new URL('../audit-allowlist.json', import.meta.url), 'utf8')).advisories;
const today = new Date().toISOString().slice(0, 10);

let raw;
try {
  raw = execFileSync('npm', ['audit', '--omit=dev', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
} catch (err) {
  raw = err.stdout; // npm audit exits non-zero when anything is found
}
const report = JSON.parse(raw);

const findings = new Map();
for (const [pkg, vuln] of Object.entries(report.vulnerabilities ?? {})) {
  for (const via of vuln.via) {
    if (typeof via !== 'object' || !['high', 'critical'].includes(via.severity)) continue;
    const id = String(via.url ?? '').split('/').pop();
    findings.set(id, { id, pkg, severity: via.severity, title: via.title });
  }
}

const blocking = [];
for (const f of findings.values()) {
  const entry = allowlist.find((a) => a.id === f.id);
  if (!entry) blocking.push({ ...f, why: 'not allowlisted' });
  else if (entry.expires < today) blocking.push({ ...f, why: `allowlist entry expired ${entry.expires}` });
  else console.log(`allowed  ${f.severity.padEnd(8)} ${f.pkg} ${f.id} (until ${entry.expires})`);
}

for (const b of blocking) console.log(`::error::${b.severity} ${b.pkg} ${b.id}: ${b.title} (${b.why})`);
if (blocking.length) {
  console.log(`\n${blocking.length} blocking high/critical advisor${blocking.length === 1 ? 'y' : 'ies'} in production dependencies.`);
  process.exit(1);
}
console.log(`\nNo blocking high/critical advisories (${findings.size} reviewed and allowlisted).`);
