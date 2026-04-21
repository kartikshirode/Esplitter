const levels = { error: 0, warn: 1, info: 2, debug: 3 };
const threshold = levels[process.env.LOG_LEVEL || 'info'] ?? 2;

function fmt(level, msg, meta) {
  const line = { t: new Date().toISOString(), level, msg };
  if (meta) line.meta = meta;
  return JSON.stringify(line);
}

module.exports = {
  error: (m, meta) => levels.error <= threshold && console.error(fmt('error', m, meta)),
  warn: (m, meta) => levels.warn <= threshold && console.warn(fmt('warn', m, meta)),
  info: (m, meta) => levels.info <= threshold && console.log(fmt('info', m, meta)),
  debug: (m, meta) => levels.debug <= threshold && console.log(fmt('debug', m, meta)),
};
