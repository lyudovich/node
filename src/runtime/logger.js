import process from 'node:process';
import { currentContext } from './context.js';

/** @param {(line: string) => void} [sink] @returns {import('../contracts.js').Logger} */
export function createLogger(sink = (line) => process.stdout.write(line)) {
  /** @param {string} level @param {string} event @param {Record<string, unknown>} details */
  function write(level, event, details) {
    sink(
      JSON.stringify({
        ...details,
        businessProcessId: currentContext().id,
        level,
        event,
      }) + '\n',
    );
  }

  return {
    info: (event, details = {}) => write('info', event, details),
    error: (event, details = {}) => write('error', event, details),
  };
}
