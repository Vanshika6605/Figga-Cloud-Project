const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const currentLevel = LEVELS[process.env.LOG_LEVEL || 'info'] ?? LEVELS.info;

function format(level, message, meta) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(meta && Object.keys(meta).length > 0 ? { meta } : {}),
  };
  return JSON.stringify(entry);
}

export const logger = {
  error(message, meta) {
    if (currentLevel >= LEVELS.error) console.error(format('error', message, meta));
  },
  warn(message, meta) {
    if (currentLevel >= LEVELS.warn) console.warn(format('warn', message, meta));
  },
  info(message, meta) {
    if (currentLevel >= LEVELS.info) console.log(format('info', message, meta));
  },
  debug(message, meta) {
    if (currentLevel >= LEVELS.debug) console.log(format('debug', message, meta));
  },
};
