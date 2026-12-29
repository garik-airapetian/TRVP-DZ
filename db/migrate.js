const { runSql } = require('./connection');

async function migrate() {
  await runSql(`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  await runSql(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'шт.',
      stock INTEGER NOT NULL CHECK (stock >= 0)
    )
  `);

  await runSql(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      order_date TEXT NOT NULL
    )
  `);

  await runSql(`
    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `);
}

if (require.main === module) {
  migrate()
    .then(() => {
      console.log('Миграция схемы БД успешно выполнена.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Ошибка миграции БД:', err.message);
      process.exit(1);
    });
}

module.exports = { migrate };
