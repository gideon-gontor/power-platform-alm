/**
 * Writes one JSON log line. Errors go to stderr so a failed step shows them.
 * @param {'info' | 'error'} level
 * @param {string} event Stable event name.
 * @param {Record<string, unknown>} [data]
 */
export function log(level, event, data = {}) {
  const stream = level === 'error' ? process.stderr : process.stdout;
  stream.write(`${JSON.stringify({ level, event, ...data })}\n`);
}

/**
 * Runs a script's main function and turns any failure into a logged error and exit code 1.
 * @param {() => void | Promise<void>} main
 */
export async function runScript(main) {
  try {
    await main();
  } catch (error) {
    log('error', 'script_failed', {
      code: error.code ?? 'UNEXPECTED',
      message: error.message,
      context: error.context ?? {},
    });
    process.exitCode = 1;
  }
}
