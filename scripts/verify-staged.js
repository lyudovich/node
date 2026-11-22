import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import process from 'node:process';

const npm = process.env.npm_execpath;
if (!npm) {
  throw new Error('Run this check with npm run verify:staged.');
}

// The snapshot inherits access to the checkout's installed npm tools.
const snapshot = mkdtempSync(join('node_modules', '.staged-'));

try {
  const prefix = snapshot.split(sep).join('/') + '/';
  execFileSync('git', ['checkout-index', '--all', `--prefix=${prefix}`], {
    stdio: 'inherit',
  });
  execFileSync(process.execPath, [npm, 'run', 'verify'], {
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
