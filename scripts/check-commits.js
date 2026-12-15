import { execFileSync } from 'node:child_process';
import process from 'node:process';

const [base, head] = process.argv.slice(2);
const fullSha = /^[0-9a-f]{40}$/;
const conventional = /^[a-z][a-z0-9-]*(?:\([\w./-]+\))?!?: \S/u;

if (!fullSha.test(base ?? '') || !fullSha.test(head ?? '')) {
  console.error('Usage: node scripts/check-commits.js <base-sha> <head-sha>');
  process.exitCode = 2;
} else {
  const commits = execFileSync(
    'git',
    ['log', '--format=%H%x00%s', base + '..' + head],
    {
      encoding: 'utf8',
    },
  )
    .trimEnd()
    .split('\n')
    .filter(Boolean);
  const violations = commits.filter(
    (commit) => !conventional.test(commit.split('\0')[1]),
  );
  for (const commit of violations)
    console.error(
      'Invalid Conventional Commits header in ' + commit.split('\0')[0],
    );
  if (violations.length) process.exitCode = 1;
  else console.log('Conventional Commit headers checked: ' + commits.length);
}
