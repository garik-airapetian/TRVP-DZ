const { runSql, getSql } = require('./connection');
const { migrate } = require('./migrate');

const INITIAL_PRODUCTS = [
  { id: 'PRD-001', name: 'Сахар-песок', unit: 'кг', stock: 50 },
  { id: 'PRD-002', name: 'Мука пшеничная', unit: 'кг', stock: 40 },
  { id: 'PRD-003', name: 'Масло подсолнечное', unit: 'л', stock: 30 },
  { id: 'PRD-004', name: 'Молоко питьевое', unit: 'л', stock: 35 },
  { id: 'PRD-005', name: 'Яйца куриные (десяток)', unit: 'уп.', stock: 60 },
  { id: 'PRD-006', name: 'Соль поваренная', unit: 'кг', stock: 45 },
  { id: 'PRD-007', name: 'Вода питьевая 5л', unit: 'шт.', stock: 25 },
  { id: 'PRD-008', name: 'Чай чёрный листовой', unit: 'уп.', stock: 30 }
];

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function seed() {
  await migrate();

  const existingProducts = await getSql(`SELECT COUNT(*) AS cnt FROM products`);
  if (existingProducts.cnt === 0) {
    for (const p of INITIAL_PRODUCTS) {
      await runSql(
        `INSERT INTO products (id, name, unit, stock) VALUES (?, ?, ?, ?)`,
        [p.id, p.name, p.unit, p.stock]
      );
    }
    console.log('Начальная номенклатура товаров успешно добавлена.');
  } else {
    console.log('Таблица товаров уже содержит данные — пропускаем заполнение товаров.');
  }

  const stateRow = await getSql(`SELECT value FROM app_state WHERE key = 'current_date'`);
  if (!stateRow) {
    const today = getTodayStr();
    await runSql(`INSERT INTO app_state (key, value) VALUES ('current_date', ?)`, [today]);
    console.log(`Установлена начальная текущая дата: ${today}`);
  }
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Ошибка заполнения начальных данных:', err.message);
      process.exit(1);
    });
}

module.exports = { seed };
