import { spawn } from 'node:child_process';
import { once } from 'node:events';
import process from 'node:process';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/repositories/postgres/database.js';
import { postgresRepositories } from '../src/repositories/postgres/repositories.js';
import { runProcess } from '../src/runtime/context.js';
import { createLogger } from '../src/runtime/logger.js';

const postgres = process.argv.includes('--postgres');
const logger = createLogger(() => {});
let database;
let app;

try {
  if (postgres) {
    database = openDatabase(logger);
    await runProcess(() => database.ready());
  }
  app = createApp({
    logger,
    repositories: database ? postgresRepositories(database) : undefined,
  });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');

  const address = app.address();
  const baseUrl = 'http://127.0.0.1:' + address.port;
  console.log(
    'Postman API at ' +
      baseUrl +
      ' (' +
      (postgres ? 'PostgreSQL' : 'memory') +
      ')',
  );

  const isWindows = process.platform === 'win32';

  const cli = spawn(
    isWindows ? 'cmd.exe' : 'postman',
    isWindows
      ? [
          '/d',
          '/s',
          '/c',
          'postman.cmd collection run postman/hotel-booking-lab-02.postman_collection.json --env-var baseUrl=' +
            baseUrl +
            ' --no-report-events',
        ]
      : [
          'collection',
          'run',
          'postman/hotel-booking-lab-02.postman_collection.json',
          '--env-var',
          'baseUrl=' + baseUrl,
          '--no-report-events',
        ],
    { stdio: 'inherit', windowsHide: true },
  );
  const [exitCode] = await once(cli, 'exit');
  process.exitCode = exitCode ?? 1;
} catch (error) {
  if (error.code === 'ENOENT') {
    console.error(
      'Команду postman не знайдено. Перевір доступність Postman CLI в цьому терміналі.',
    );
  } else {
    console.error(error.message);
    if (postgres && !app) {
      console.error(
        'Підготуй демонстраційну БД командами db:up, db:migrate та db:seed.',
      );
    }
  }
  process.exitCode = 1;
} finally {
  if (app?.listening) {
    await new Promise((resolve) => app.close(resolve));
  }
  await database?.close();
}
