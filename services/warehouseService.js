const crypto = require('crypto');
const { runSql, getSql, allSql } = require('../db/connection');

function generateId(prefix) {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function getCurrentDate() {
  const row = await getSql(`SELECT value FROM app_state WHERE key = 'current_date'`);
  if (!row) {
    throw new Error('Системная дата не инициализирована. Выполните npm run seed.');
  }
  return row.value;
}

async function cleanupExpiredOrders(currentDate) {
  await runSql(`DELETE FROM orders WHERE order_date < ?`, [currentDate]);
}

async function getAvailableStock(productId, excludeItemId = null) {
  const product = await getSql(`SELECT stock FROM products WHERE id = ?`, [productId]);
  if (!product) {
    const err = new Error('Выбранный товар не найден в номенклатуре.');
    err.status = 404;
    throw err;
  }

  let query = `SELECT COALESCE(SUM(quantity), 0) AS reserved FROM order_items WHERE product_id = ?`;
  const params = [productId];

  if (excludeItemId) {
    query += ` AND id != ?`;
    params.push(excludeItemId);
  }

  const row = await getSql(query, params);
  return product.stock - row.reserved;
}

async function getState() {
  const currentDate = await getCurrentDate();
  await cleanupExpiredOrders(currentDate);

  const products = await allSql(`SELECT * FROM products ORDER BY id`);
  const orders = await allSql(`SELECT * FROM orders ORDER BY order_date ASC, id ASC`);
  const items = await allSql(`
    SELECT oi.*, p.name AS product_name, p.unit AS product_unit
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    ORDER BY oi.id ASC
  `);

  const productsWithStats = products.map((p) => {
    const reserved = items
      .filter((i) => i.product_id === p.id)
      .reduce((sum, i) => sum + i.quantity, 0);
    return {
      ...p,
      reserved,
      available: p.stock - reserved
    };
  });

  const ordersWithItems = orders.map((o) => ({
    ...o,
    items: items.filter((i) => i.order_id === o.id)
  }));

  return {
    currentDate,
    products: productsWithStats,
    orders: ordersWithItems
  };
}

async function createOrder(customerName, orderDate) {
  const currentDate = await getCurrentDate();

  if (!customerName || !String(customerName).trim() || !orderDate) {
    const err = new Error('Укажите ФИО заказчика и дату заказа.');
    err.status = 400;
    throw err;
  }

  if (orderDate < currentDate) {
    const err = new Error(`Дата заказа (${orderDate}) не может быть меньше текущей даты (${currentDate}).`);
    err.status = 400;
    throw err;
  }

  const id = generateId('ORD');
  const trimmedName = String(customerName).trim();

  await runSql(
    `INSERT INTO orders (id, customer_name, order_date) VALUES (?, ?, ?)`,
    [id, trimmedName, orderDate]
  );

  return { id, customer_name: trimmedName, order_date: orderDate, items: [] };
}

async function updateOrder(id, customerName, orderDate) {
  const currentDate = await getCurrentDate();

  if (!customerName || !String(customerName).trim() || !orderDate) {
    const err = new Error('ФИО заказчика и дата заказа обязательны.');
    err.status = 400;
    throw err;
  }

  if (orderDate < currentDate) {
    const err = new Error(`Дата заказа не может быть раньше текущей даты (${currentDate}).`);
    err.status = 400;
    throw err;
  }

  const result = await runSql(
    `UPDATE orders SET customer_name = ?, order_date = ? WHERE id = ?`,
    [String(customerName).trim(), orderDate, id]
  );

  if (result.changes === 0) {
    const err = new Error('Заказ не найден.');
    err.status = 404;
    throw err;
  }

  return { id, customer_name: String(customerName).trim(), order_date: orderDate };
}

async function deleteOrder(id) {
  const result = await runSql(`DELETE FROM orders WHERE id = ?`, [id]);
  if (result.changes === 0) {
    const err = new Error('Заказ не найден.');
    err.status = 404;
    throw err;
  }
  return { message: 'Заказ удалён.' };
}
async function addOrderItem(orderId, productId, quantity) {
  const qty = Number(quantity);
  if (!productId || !Number.isInteger(qty) || qty <= 0) {
    const err = new Error('Выберите товар и укажите целое положительное количество.');
    err.status = 400;
    throw err;
  }

  const order = await getSql(`SELECT id FROM orders WHERE id = ?`, [orderId]);
  if (!order) {
    const err = new Error('Заказ не найден.');
    err.status = 404;
    throw err;
  }

  const available = await getAvailableStock(productId);
  if (qty > available) {
    const err = new Error(`Недостаточно товара на складе! Доступно для заказа: ${available}.`);
    err.status = 400;
    throw err;
  }

  const existingItem = await getSql(
    `SELECT * FROM order_items WHERE order_id = ? AND product_id = ?`,
    [orderId, productId]
  );

  if (existingItem) {
    const newQty = existingItem.quantity + qty;
    await runSql(`UPDATE order_items SET quantity = ? WHERE id = ?`, [newQty, existingItem.id]);
    return { id: existingItem.id, order_id: orderId, product_id: productId, quantity: newQty, merged: true };
  }

  const id = generateId('ITM');
  await runSql(
    `INSERT INTO order_items (id, order_id, product_id, quantity) VALUES (?, ?, ?, ?)`,
    [id, orderId, productId, qty]
  );

  return { id, order_id: orderId, product_id: productId, quantity: qty, merged: false };
}

async function updateOrderItem(id, productId, quantity) {
  const qty = Number(quantity);
  if (!productId || !Number.isInteger(qty) || qty <= 0) {
    const err = new Error('Укажите корректный товар и целое положительное количество.');
    err.status = 400;
    throw err;
  }

  const currentItem = await getSql(`SELECT * FROM order_items WHERE id = ?`, [id]);
  if (!currentItem) {
    const err = new Error('Позиция заказа не найдена.');
    err.status = 404;
    throw err;
  }

  const available = await getAvailableStock(productId, id);
  if (qty > available) {
    const err = new Error(`Превышен остаток на складе! Максимум доступно: ${available}.`);
    err.status = 400;
    throw err;
  }

  const duplicateItem = await getSql(
    `SELECT * FROM order_items WHERE order_id = ? AND product_id = ? AND id != ?`,
    [currentItem.order_id, productId, id]
  );

  if (duplicateItem) {
    const combinedQty = duplicateItem.quantity + qty;
    await runSql(`UPDATE order_items SET quantity = ? WHERE id = ?`, [combinedQty, duplicateItem.id]);
    await runSql(`DELETE FROM order_items WHERE id = ?`, [id]);
    return { id: duplicateItem.id, product_id: productId, quantity: combinedQty, merged: true };
  }

  await runSql(
    `UPDATE order_items SET product_id = ?, quantity = ? WHERE id = ?`,
    [productId, qty, id]
  );

  return { id, product_id: productId, quantity: qty, merged: false };
}

async function transferOrderItem(id, targetOrderId) {
  if (!targetOrderId) {
    const err = new Error('Не указан целевой заказ для перевода.');
    err.status = 400;
    throw err;
  }

  const item = await getSql(`SELECT * FROM order_items WHERE id = ?`, [id]);
  if (!item) {
    const err = new Error('Позиция не найдена.');
    err.status = 404;
    throw err;
  }

  if (item.order_id === targetOrderId) {
    const err = new Error('Позиция уже находится в этом заказе.');
    err.status = 400;
    throw err;
  }

  const targetOrder = await getSql(`SELECT id FROM orders WHERE id = ?`, [targetOrderId]);
  if (!targetOrder) {
    const err = new Error('Целевой заказ не найден.');
    err.status = 404;
    throw err;
  }

  const existingInTarget = await getSql(
    `SELECT * FROM order_items WHERE order_id = ? AND product_id = ?`,
    [targetOrderId, item.product_id]
  );

  if (existingInTarget) {
    const combinedQty = existingInTarget.quantity + item.quantity;
    await runSql(`UPDATE order_items SET quantity = ? WHERE id = ?`, [combinedQty, existingInTarget.id]);
    await runSql(`DELETE FROM order_items WHERE id = ?`, [id]);
    return { message: 'Позиция переведена и объединена с существующей.', merged: true };
  }

  await runSql(`UPDATE order_items SET order_id = ? WHERE id = ?`, [targetOrderId, id]);
  return { message: 'Позиция успешно переведена в другой заказ.', merged: false };
}

async function deleteOrderItem(id) {
  const result = await runSql(`DELETE FROM order_items WHERE id = ?`, [id]);
  if (result.changes === 0) {
    const err = new Error('Позиция не найдена.');
    err.status = 404;
    throw err;
  }
  return { message: 'Позиция удалена из заказа.' };
}

async function advanceNextDay() {
  const currentDate = await getCurrentDate();

  const dueOrders = await allSql(`SELECT id FROM orders WHERE order_date <= ?`, [currentDate]);
  const dueOrderIds = dueOrders.map((o) => o.id);

  if (dueOrderIds.length > 0) {
    const placeholders = dueOrderIds.map(() => '?').join(',');
    const itemsToShip = await allSql(
      `SELECT product_id, SUM(quantity) AS total_qty FROM order_items WHERE order_id IN (${placeholders}) GROUP BY product_id`,
      dueOrderIds
    );

    for (const item of itemsToShip) {
      await runSql(
        `UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?`,
        [item.total_qty, item.product_id]
      );
    }

    await runSql(`DELETE FROM orders WHERE order_date <= ?`, [currentDate]);
  }

  const [y, m, d] = currentDate.split('-').map(Number);
  const nextDateObj = new Date(Date.UTC(y, m - 1, d + 1));
  const nextDate = nextDateObj.toISOString().slice(0, 10);

  await runSql(`UPDATE app_state SET value = ? WHERE key = 'current_date'`, [nextDate]);

  const products = await allSql(`SELECT id FROM products`);
  for (const p of products) {
    const incomingQty = Math.floor(Math.random() * 16) + 5;
    await runSql(`UPDATE products SET stock = stock + ? WHERE id = ?`, [incomingQty, p.id]);
  }

  return {
    newDate: nextDate,
    shippedOrdersCount: dueOrderIds.length
  };
}

module.exports = {
  getState,
  createOrder,
  updateOrder,
  deleteOrder,
  addOrderItem,
  updateOrderItem,
  transferOrderItem,
  deleteOrderItem,
  advanceNextDay
};
