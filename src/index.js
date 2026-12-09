import process from 'node:process';
import { createApp } from './app.js';

const host = process.env.HOST ?? '127.0.0.1';
const usesDefaultPort = process.env.PORT === undefined;
let port = Number(process.env.PORT ?? 3000);

const server = createApp();

server.on(
  'error',
  /** @param {NodeJS.ErrnoException} error */ (error) => {
    if (error.code === 'EADDRINUSE' && usesDefaultPort && port < 65535) {
      const unavailablePort = port;
      port += 1;
      console.warn(`Port ${unavailablePort} is busy; trying ${port}.`);
      server.listen(port, host);
      return;
    }

    if (error.code === 'EADDRINUSE') {
      console.error(
        `Port ${port} is already in use. Choose another port, for example: $env:PORT=3001; npm.cmd start`,
      );
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  },
);

server.on('listening', () => {
  console.info(`Listening on http://${host}:${port}`);
});

server.listen(port, host);
