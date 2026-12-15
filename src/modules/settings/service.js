import { requireActor } from '../accounts/service.js';
import { AppError } from '../../runtime/errors.js';

/** @param {import('../../contracts.js').Repositories['settings']} settings */
export function createSettingsService(settings) {
  return {
    async get() {
      requireActor('admin');
      return { minimumCancellationHours: await settings.get() };
    },
    /** @param {Record<string, unknown>} body */
    async update({ minimumCancellationHours }) {
      requireActor('admin');
      if (
        typeof minimumCancellationHours !== 'number' ||
        !Number.isInteger(minimumCancellationHours) ||
        minimumCancellationHours < 0 ||
        minimumCancellationHours > 720
      ) {
        throw new AppError(
          'INVALID_INPUT',
          'Minimum cancellation hours must be an integer from 0 to 720.',
        );
      }
      return {
        minimumCancellationHours: await settings.update(
          minimumCancellationHours,
        ),
      };
    },
  };
}
