import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const formatOnly = process.argv.includes('--format-only');
const npm = process.env.npm_execpath;
if (!formatOnly && !npm) {
  throw new Error('Run this check with npm run verify:staged.');
}

if (
  formatOnly &&
  execFileSync('git', ['diff', '--cached', '--name-only', '-z']).length === 0
) {
  process.exit(0);
}

const command = formatOnly
  ? [
      fileURLToPath(import.meta.resolve('prettier/bin/prettier.cjs')),
      '--check',
      '.',
    ]
  : [npm, 'run', 'verify'];

// The snapshot inherits access to the checkout's installed npm tools.
const snapshot = mkdtempSync(join('node_modules', '.staged-'));

try {
  const prefix = snapshot.split(sep).join('/') + '/';
  execFileSync('git', ['checkout-index', '--all', `--prefix=${prefix}`], {
    stdio: 'inherit',
  });
  execFileSync(process.execPath, command, {
    cwd: snapshot,
    stdio: 'inherit',
  });
} catch (error) {
  if (typeof error.status !== 'number') {
    console.error(error.message);
  }
  process.exitCode = error.status ?? 1;
} finally {
  rmSync(snapshot, { recursive: true, force: true });
}
