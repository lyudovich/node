import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/** @type {AsyncLocalStorage<import('../contracts.js').RequestContext>} */
const storage = new AsyncLocalStorage();

/** @template T @param {() => T} task */
export function runProcess(task) {
  return storage.run({ id: randomUUID(), actor: null }, task);
}

export function currentContext() {
  const context = storage.getStore();
  if (!context) throw new Error('Missing application process context');
  return context;
}
