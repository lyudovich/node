export class AppError extends Error {
  /** @param {import('../contracts.js').ErrorCode} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
