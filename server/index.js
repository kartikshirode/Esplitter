require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');
const log = require('./lib/logging');

const port = Number(process.env.PORT || 3000);

async function start() {
  if (!process.env.JWT_SECRET) {
    log.error('JWT_SECRET is not set');
    process.exit(1);
  }
  await sequelize.authenticate();
  await sequelize.sync();
  app.listen(port, () => log.info(`Esplitter listening on :${port}`));
}

start().catch((err) => {
  log.error('Failed to start server', { error: err.message });
  process.exit(1);
});
