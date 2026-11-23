/* global AbortController */
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { clearTimeout, setTimeout } from 'node:timers';
import { promisify } from 'node:util';
import { runPostmanCollection } from './postman-collection.js';

const exec = promisify(execFile);
const interrupted = new AbortController();
const interrupt = () => interrupted.abort();
process.once('SIGINT', interrupt);
process.once('SIGTERM', interrupt);

const composeProject = 'hotel-booking-lab03-' + randomUUID().slice(0, 8);
const compose = ['compose', '-f', 'compose.yaml', '-p', composeProject];
const composeEnv = { ...process.env, HOTEL_DB_PORT: '0' };

async function run(command, args, env, signal = interrupted.signal) {
  const child = spawn(command, args, {
    env,
    signal: signal ?? undefined,
    stdio: 'inherit',
    windowsHide: true,
  });
  const [code] = await once(child, 'close');
  if (code !== 0)
    throw new Error(
      command + ' ' + args.join(' ') + ' failed (exit ' + code + ').',
    );
}

async function runE2E(env) {
  const child = spawn(process.execPath, ['src/index.js'], {
    env: { ...env, HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const exit = new Promise((resolve) => child.once('close', resolve));
  const output = createInterface({ input: child.stdout });
  let timer;
  let abortStartup;

  try {
    const baseUrl = await new Promise((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('API startup timed out.')),
        10000,
      );
      abortStartup = () => reject(new Error('Test run interrupted.'));
      interrupted.signal.addEventListener('abort', abortStartup, {
        once: true,
      });
      child.once('error', reject);
      child.once('close', (code) =>
        reject(
          new Error('The API stopped during startup (exit ' + code + ').'),
        ),
      );
      output.on('line', (line) => {
        try {
          const entry = JSON.parse(line);
          if (entry.event === 'app.listening') resolve(entry.url);
          if (entry.level === 'error') console.error(line);
        } catch (error) {
          reject(error);
        }
      });
      if (interrupted.signal.aborted) abortStartup();
    });
    clearTimeout(timer);

    console.log('E2E API: ' + baseUrl);
    const code = await runPostmanCollection(baseUrl, interrupted.signal);
    if (code !== 0) throw new Error('Postman E2E failed (exit ' + code + ').');
  } finally {
    clearTimeout(timer);
    if (abortStartup)
      interrupted.signal.removeEventListener('abort', abortStartup);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exit;
    output.close();
  }
}

let databaseRequested = false;
try {
  console.log('1. Unit та HTTP-тести на статичних даних');
  const memoryEnv = { ...process.env };
  delete memoryEnv.LAB02_TEST_DATABASE_URL;
  await run(process.execPath, ['--test', 'test'], memoryEnv);

  console.log('2. Інтеграція HTTP і PostgreSQL');
  databaseRequested = true;
  await run('docker', [...compose, 'up', '-d', '--wait'], composeEnv);
  const { stdout } = await exec('docker', [...compose, 'port', 'db', '5432'], {
    env: composeEnv,
    signal: interrupted.signal,
    windowsHide: true,
  });
  const port = /^127\.0\.0\.1:(\d+)$/.exec(stdout.trim())?.[1];
  if (!port)
    throw new Error('Could not determine the loopback PostgreSQL port.');
  const databaseUrl =
    'postgresql://hotel_booking:hotel_booking_dev@127.0.0.1:' +
    port +
    '/hotel_booking_lab02';
  const databaseEnv = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    LAB02_TEST_DATABASE_URL: databaseUrl,
  };
  await run(process.execPath, ['scripts/db.js', 'migrate'], databaseEnv);
  await run(process.execPath, ['scripts/db.js', 'seed'], databaseEnv);
  await run(
    process.execPath,
    ['--test', 'test/lab02-booking.test.js'],
    databaseEnv,
  );

  console.log('3. E2E через основний процес API й Postman');
  await runE2E(databaseEnv);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (databaseRequested) {
    try {
      await run('docker', [...compose, 'down', '--volumes'], composeEnv, null);
    } catch (error) {
      console.error(
        'Could not clean up ' + composeProject + ': ' + error.message,
      );
      process.exitCode = 1;
    }
  }
  process.removeListener('SIGINT', interrupt);
  process.removeListener('SIGTERM', interrupt);
}
