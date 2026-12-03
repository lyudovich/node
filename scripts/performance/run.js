/* global AbortController */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism, cpus, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import process from 'node:process';
import { setTimeout as pause } from 'node:timers/promises';
import { URL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  adminPassword,
  guestPassword,
  otherPassword,
  runWorkload,
} from './workload.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ref: { type: 'string', default: 'HEAD' },
    vus: { type: 'string', default: '12' },
    iterations: { type: 'string', default: '20' },
    repeats: { type: 'string' },
  },
});
const [mode] = positionals;
if (!['load', 'profile'].includes(mode) || positionals.length !== 1)
  throw new Error('Choose load or profile.');

function integer(value, min, max) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max)
    throw new Error(`Expected an integer within ${min}–${max}, got ${value}.`);
  return number;
}

function command(executable, args, options = {}) {
  return execFileSync(executable, args, {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 180000,
    ...options,
  }).trim();
}

const users = integer(values.vus, 1, 24);
const iterations = integer(values.iterations, 1, 60);
const repeats = integer(values.repeats ?? (mode === 'load' ? '3' : '1'), 1, 7);
const revision = command('git', [
  'rev-parse',
  '--verify',
  '--end-of-options',
  values.ref + '^{commit}',
]);
const project = 'hotel-booking-perf-' + randomUUID().slice(0, 8);
const temp = realpathSync(tmpdir());
const checkout = mkdtempSync(join(temp, 'hotel-booking-perf-'));
const out = join(
  'reports',
  'performance',
  mode + '-' + revision.slice(0, 7) + '-' + project.slice(-8),
);
mkdirSync(out, { recursive: true });

const compose = [
  'compose',
  '--project-name',
  project,
  '--project-directory',
  checkout,
  '-f',
  join(checkout, 'compose.yaml'),
  '-f',
  join(checkout, 'compose.staging.yaml'),
  '-f',
  join(checkout, 'compose.performance.json'),
];
const env = { ...process.env, APP_COMMIT_SHA: revision, HOTEL_STAGE_PORT: '0' };
const docker = (...args) => command('docker', [...compose, ...args], { env });
function psql(input) {
  return command(
    'docker',
    [
      ...compose,
      'exec',
      '-T',
      'db',
      'psql',
      '-X',
      '-P',
      'pager=off',
      '-At',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'hotel_booking',
      '-d',
      'hotel_booking_lab02',
    ],
    { env, input },
  );
}

const shutdown = new AbortController();
const stop = () => shutdown.abort();
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

function readAsset(name) {
  return readFileSync(new URL(name, import.meta.url), 'utf8');
}

function databaseIo() {
  const [read, write, hits, reads] = psql(`
    SELECT blk_read_time, blk_write_time, blks_hit, blks_read
    FROM pg_stat_database WHERE datname = current_database();
  `)
    .split('|')
    .map(Number);
  return { read, write, hits, reads };
}

const round = (value) => Math.round(value * 100) / 100;
function runtimeMetrics(run) {
  const samples = docker('exec', '-T', 'api', 'cat', '/tmp/hotel-perf.ndjson')
    .split('\n')
    .map((sample) => JSON.parse(sample))
    .filter(({ start, end }) => start >= run.startEpoch && end <= run.endEpoch);
  const total = (key) => samples.reduce((sum, sample) => sum + sample[key], 0);
  if (!samples.length) return null;
  return {
    samples: samples.length,
    sampledMs: round(total('elapsedMs')),
    cpuMs: round(total('cpuMs')),
    cpuPercentOfOneCore: round((100 * total('cpuMs')) / total('elapsedMs')),
    mainLoopActivePercent: round(
      (100 *
        samples.reduce(
          (sum, item) => sum + item.elapsedMs * item.loopActive,
          0,
        )) /
        total('elapsedMs'),
    ),
    peakRssMiB: round(Math.max(...samples.map(({ rssMiB }) => rssMiB))),
    maxWindowP99LoopMs: round(
      Math.max(...samples.map(({ loopP99Ms }) => loopP99Ms)),
    ),
  };
}

function summarizeCpu(path) {
  const { nodes, samples, timeDeltas } = JSON.parse(readFileSync(path, 'utf8'));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const parents = new Map(
    nodes.flatMap(({ id, children = [] }) =>
      children.map((child) => [child, id]),
    ),
  );
  const self = new Map();
  let kdfOnMainMs = 0;
  let activeMs = 0;
  for (const [index, id] of samples.entries()) {
    const name = byId.get(id).callFrame.functionName || '(anonymous)';
    const ms = timeDeltas[index] / 1000;
    self.set(name, (self.get(name) ?? 0) + ms);
    if (name !== '(idle)') activeMs += ms;
    for (let frame = id; frame !== undefined; frame = parents.get(frame)) {
      if (byId.get(frame).callFrame.functionName !== 'scryptSync') continue;
      kdfOnMainMs += ms;
      break;
    }
  }
  return {
    mainThreadNonIdleMs: round(activeMs),
    scryptSyncOnStackMs: round(kdfOnMainMs),
    scryptSyncShareOfNonIdlePercent: round((100 * kdfOnMainMs) / activeMs),
    topSelfMs: Object.fromEntries(
      [...self]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, ms]) => [name, round(ms)]),
    ),
  };
}

const expected =
  users * iterations * 9 + Math.floor(users / 3) * Math.ceil(iterations / 8);
const output = {
  mode,
  revision,
  users,
  iterations,
  repeats,
  host: {
    node: process.version,
    os: process.platform,
    cpu: cpus()[0]?.model,
    logicalCpus: availableParallelism(),
  },
  runs: [],
};
let starting = false;
try {
  const bundle = join(checkout, 'source.tar');
  command('git', ['archive', '--format=tar', '--output=' + bundle, revision]);
  command('tar', ['-xf', bundle, '-C', checkout]);
  const probe = join(checkout, 'lab05-metrics.cjs');
  copyFileSync(new URL('metrics.cjs', import.meta.url), probe);
  const profileFlags =
    mode === 'profile'
      ? [
          '--cpu-prof',
          '--cpu-prof-dir=/tmp',
          '--cpu-prof-name=lab05.cpuprofile',
        ]
      : [];
  writeFileSync(
    join(checkout, 'compose.performance.json'),
    JSON.stringify({
      services: {
        db: { command: ['postgres', '-c', 'track_io_timing=on'] },
        api: {
          cpus: 2,
          mem_limit: '512m',
          volumes: [
            {
              type: 'bind',
              source: probe,
              target: '/tmp/lab05-metrics.cjs',
              read_only: true,
            },
          ],
          command: [
            'node',
            '--require',
            '/tmp/lab05-metrics.cjs',
            ...profileFlags,
            'src/index.js',
            '--migrate',
          ],
        },
      },
    }),
  );
  console.log('Starting isolated staging for ' + revision);
  starting = true;
  docker('up', '--build', '--wait', '--wait-timeout', '90');
  shutdown.signal.throwIfAborted();
  const address = docker('port', 'api', '10000');
  if (!/^127\.0\.0\.1:\d+$/.test(address))
    throw new Error('Expected a loopback staging endpoint.');
  const url = 'http://' + address;
  command(process.execPath, ['scripts/check-deployment.js', url, revision]);
  output.target = {
    node: docker('exec', '-T', 'api', 'node', '--version'),
    postgres: psql('SHOW server_version;'),
    docker: command('docker', ['version', '--format', '{{.Server.Version}}']),
    apiCpuLimit: 2,
    apiMemoryLimitMiB: 512,
  };
  docker(
    'exec',
    '-T',
    '-e',
    'STAGING_GUEST_PASSWORD=' + guestPassword,
    '-e',
    'STAGING_GUEST2_PASSWORD=' + otherPassword,
    '-e',
    'STAGING_ADMIN_PASSWORD=' + adminPassword,
    'api',
    'node',
    'scripts/db.js',
    'seed:staging',
  );
  psql(readAsset('fixture.sql'));
  const plans = psql(readAsset('plans.sql'));
  writeFileSync(join(out, 'database.plans.txt'), plans + '\n');
  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    shutdown.signal.throwIfAborted();
    psql(
      "TRUNCATE sessions; DELETE FROM bookings WHERE idempotency_key LIKE 'perf-run-%'; VACUUM ANALYZE bookings;",
    );
    const warmup = await runWorkload(
      url,
      users,
      2,
      `warm-${repeat}`,
      shutdown.signal,
    );
    if (Object.keys(warmup.errors).length)
      throw new Error('Warmup failed: ' + JSON.stringify(warmup.errors));
    const before = databaseIo();
    const run = await runWorkload(
      url,
      users,
      iterations,
      `measure-${repeat}`,
      shutdown.signal,
    );
    const app = runtimeMetrics(run);
    await pause(1100);
    const after = databaseIo();
    const database = {
      readMs: round(after.read - before.read),
      writeMs: round(after.write - before.write),
      bufferHits: after.hits - before.hits,
      blocksRead: after.reads - before.reads,
    };
    output.runs.push({ ...run, app, database });
    console.log(
      `Run ${repeat}: ${run.requests} requests, ${run.requestsPerSecond} req/s, p95 ${run.latency.all?.p95} ms`,
    );
    if (Object.keys(run.errors).length || run.requests !== expected)
      throw new Error(
        'Unexpected request results: ' + JSON.stringify(run.errors),
      );
  }
  if (mode === 'profile') {
    docker('stop', 'api');
    const target = join(out, 'cpu.cpuprofile');
    docker('cp', 'api:/tmp/lab05.cpuprofile', target);
    output.cpuProfile = summarizeCpu(target);
  }
} catch (error) {
  if (error.stderr) console.error(String(error.stderr).trim());
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try {
    writeFileSync(
      join(out, 'summary.json'),
      JSON.stringify(output, null, 2) + '\n',
    );
    console.log('Reports: ' + out);
  } finally {
    try {
      if (starting) docker('down', '--volumes', '--rmi', 'local');
    } finally {
      const resolved = realpathSync(checkout);
      if (
        dirname(resolved) === temp &&
        basename(resolved).startsWith('hotel-booking-perf-')
      )
        rmSync(resolved, { recursive: true, force: true });
      process.removeListener('SIGINT', stop);
      process.removeListener('SIGTERM', stop);
    }
  }
}
