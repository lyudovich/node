import process from 'node:process';
import { createApp } from './app.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);

createApp().listen(port, host, () => {
  console.info(`Listening on http://${host}:${port}`);
});
