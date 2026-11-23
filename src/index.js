import process from 'node:process';
import { createApp } from './app.js';
import { runProcess } from './runtime/context.js';
import { createLogger } from './runtime/logger.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);
const logger = createLogger();

runProcess(() => {
  const app = createApp({ logger });
  app.on('error', (error) => {
    logger.error('app.listen_failed', { message: error.message });
    process.exitCode = 1;
  });
  app.listen(port, host, () =>
    logger.info('app.listening', {
      url: 'http://' + host + ':' + port,
      mode: 'memory',
    }),
  );
});
