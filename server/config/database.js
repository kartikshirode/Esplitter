const { Sequelize } = require('sequelize');

const dialect = process.env.DB_DIALECT || 'sqlite';

const common = {
  logging: false,
  define: { underscored: false, timestamps: true },
};

let sequelize;
if (dialect === 'mysql') {
  sequelize = new Sequelize(
    process.env.DB_NAME || 'esplitter',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || '',
    {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      dialect: 'mysql',
      ...common,
    }
  );
} else {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: process.env.DB_SQLITE_PATH || './esplitter.db',
    ...common,
  });
}

module.exports = { sequelize };
