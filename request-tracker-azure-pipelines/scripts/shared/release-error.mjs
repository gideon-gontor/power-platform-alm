/** An error the release scripts can explain: a stable code, a message and the values involved. */
export class ReleaseError extends Error {
  /**
   * @param {string} code Stable identifier, e.g. STAGE_MISMATCH.
   * @param {string} message What went wrong, for the person reading the pipeline log.
   * @param {Record<string, unknown>} [context] Values that explain the failure. Never secrets.
   */
  constructor(code, message, context = {}) {
    super(message);
    this.name = 'ReleaseError';
    this.code = code;
    this.context = context;
  }
}
