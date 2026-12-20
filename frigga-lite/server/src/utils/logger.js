const LEVELS = { error: 0, warn: 1, info: 2 };

function resolveLevel() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  if (nodeEnv === 'test') return LEVELS.error;
  if (nodeEnv === 'production') return LEVELS.info;
  return LEVELS.info;
}

function writeLine(stream, level, message, meta) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(meta && Object.keys(meta).length > 0 ? { meta } : {}),
  };
  stream.write(`${JSON.stringify(entry)}\n`);
}

/**
 * Structured JSON logger with level driven by NODE_ENV.
 */
export const logger = {
  /**
   * Logs an informational message.
   * @param {string} message
   * @param {Record<string, unknown>} [meta]
   */
  info(message, meta) {
    if (resolveLevel() >= LEVELS.info) {
      writeLine(process.stdout, 'info', message, meta);
    }
  },

  /**
   * Logs a warning message.
   * @param {string} message
   * @param {Record<string, unknown>} [meta]
   */
  warn(message, meta) {
    if (resolveLevel() >= LEVELS.warn) {
      writeLine(process.stderr, 'warn', message, meta);
    }
  },

  /**
   * Logs an error message.
   * @param {string} message
   * @param {Record<string, unknown>} [meta]
   */
  error(message, meta) {
    if (resolveLevel() >= LEVELS.error) {
      writeLine(process.stderr, 'error', message, meta);
    }
  },
};
