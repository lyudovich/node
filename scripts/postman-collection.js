import { spawn } from 'node:child_process';
import { once } from 'node:events';
import process from 'node:process';

export async function runPostmanCollection(baseUrl, signal) {
  const cli = spawn(
    process.platform === 'win32' ? 'postman.exe' : 'postman',
    [
      'collection',
      'run',
      'postman/hotel-booking-lab-02.postman_collection.json',
      '--env-var',
      'baseUrl=' + baseUrl,
      '--no-report-events',
    ],
    { stdio: 'inherit', windowsHide: true, signal },
  );
  const [exitCode] = await once(cli, 'close');
  return exitCode ?? 1;
}
