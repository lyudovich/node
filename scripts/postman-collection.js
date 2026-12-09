import { spawn } from 'node:child_process';
import { once } from 'node:events';
import process from 'node:process';
import { URL } from 'node:url';

export async function runPostmanCollection(baseUrl, signal) {
  const url = new URL(baseUrl);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port) {
    throw new Error('Postman base URL must use a local HTTP port.');
  }

  const command = process.platform === 'win32' ? 'postman.cmd' : 'postman';
  const commandLine =
    command +
    ' collection run postman/hotel-booking-lab-02.postman_collection.json' +
    ' --env-var baseUrl=' +
    url.origin +
    ' --no-report-events';
  const cli = spawn(commandLine, [], {
    stdio: 'inherit',
    windowsHide: true,
    signal,
    shell: true,
  });
  const [exitCode] = await once(cli, 'close');
  return exitCode ?? 1;
}
