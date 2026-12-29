let state = {
  currentDate: '',
  products: [],
  orders: []
};
let selectedOrderId = null;

const currentDateDisplay = document.getElementById('current-date-display');
const nextDayBtn = document.getElementById('next-day-btn');
const messageBox = document.getElementById('message-box');
const productsTbody = document.getElementById('products-tbody');
const productsCountEl = document.getElementById('products-count');
const ordersCountEl = document.getElementById('orders-count');
const ordersContainer = document.getElementById('orders-container');
const openCreateOrderBtn = document.getElementById('open-create-order-btn');

const selectedOrderLabel = document.getElementById('selected-order-label');
const globalAddItemForm = document.getElementById('global-add-item-form');
const globalProductSelect = document.getElementById('global-product-select');
const globalQtyInput = document.getElementById('global-qty-input');
const globalAddBtn = document.getElementById('global-add-btn');

const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalCloseBtn = document.getElementById('modal-close-btn');

function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.attrs) {
    for (const [k, v] of Object.entries(options.attrs)) {
      node.setAttribute(k, v);
    }
  }
  if (options.on) {
    for (const [event, handler] of Object.entries(options.on)) {
      node.addEventListener(event, handler);
    }
  }
  node.append(...children);
  return node;
}

function openModal(title, contentNode) {
  modalTitle.textContent = title;
  modalBody.replaceChildren(contentNode);
  modalOverlay.classList.remove('hidden');
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  modalBody.replaceChildren();
}

modalCloseBtn.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => {
  if (e.target === modalOverlay) closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modalOverlay.classList.contains('hidden')) closeModal();
});

function showMessage(text, type = 'error') {
  messageBox.textContent = type === 'error' ? `${text}` : `${text}`;
  messageBox.className = `message-box ${type}`;
  clearTimeout(window.msgTimer);
  window.msgTimer = setTimeout(() => {
    messageBox.classList.add('hidden');
  }, 5500);
}

function updateGlobalAddBar() {
  const prevProductId = globalProductSelect.value;

  globalProductSelect.replaceChildren(
    ...state.products.map((p) =>
      el('option', {
        attrs: { value: p.id },
        text: `${p.name} (доступно: ${p.available} ${p.unit})`
      })
    )
  );

  if (prevProductId && state.products.some((p) => p.id === prevProductId)) {
    globalProductSelect.value = prevProductId;
  }

  const selectedOrder = state.orders.find((o) => o.id === selectedOrderId);
  if (selectedOrder) {
    selectedOrderLabel.textContent = `${selectedOrder.customer_name} (${selectedOrder.id}, отгрузка ${selectedOrder.order_date})`;
    globalProductSelect.disabled = false;
    globalQtyInput.disabled = false;
    globalAddBtn.disabled = false;
  } else {
    selectedOrderLabel.textContent = 'нет активных заказов (создайте новый заказ)';
    globalProductSelect.disabled = true;
    globalQtyInput.disabled = true;
    globalAddBtn.disabled = true;
  }
}

async function loadState() {
  const res = await fetch('/api/state');
  state = await res.json();

  if (state.orders.length === 0) {
    selectedOrderId = null;
  } else if (!state.orders.some((o) => o.id === selectedOrderId)) {
    selectedOrderId = state.orders[0].id;
  }

  currentDateDisplay.textContent = state.currentDate;
  productsCountEl.textContent = `${state.products.length} поз.`;
  ordersCountEl.textContent = state.orders.length;

  renderProducts();
  updateGlobalAddBar();
  renderOrders();
}

function renderProducts() {
  productsTbody.replaceChildren(
    ...state.products.map((p) =>
      el('tr', {},
        el('td', {}, el('code', { text: p.id })),
        el('td', { text: p.name }),
        el('td', { text: p.unit }),
        el('td', { text: `${p.stock} ${p.unit}` }),
        el('td', { text: `${p.reserved} ${p.unit}` }),
        el('td', {}, el('strong', { text: `${p.available} ${p.unit}` }))
      )
    )
  );
}

function renderOrders() {
  if (state.orders.length === 0) {
    ordersContainer.replaceChildren(
      el('p', {
        attrs: { style: 'color:#8b949e; font-size:13.5px;' },
        text: 'Активных заказов пока нет. Нажмите «Новый заказ», чтобы оформить первый заказ.'
      })
    );
    return;
  }

  const cards = state.orders.map((order) => {
    const otherOrders = state.orders.filter((o) => o.id !== order.id);
    const isToday = order.order_date === state.currentDate;
    const isSelected = order.id === selectedOrderId;

    const header = el('div', { className: 'order-header' },
      el('div', { className: 'order-header-left' },
        el('h3', { attrs: { title: order.customer_name }, text: order.customer_name }),
        el('div', { className: 'order-meta' }, 'ID: ', el('code', { text: order.id }))
      ),
      el('div', { className: 'order-header-right' },
        el('div', { className: 'order-header-buttons' },
          el('button', {
            className: 'btn-secondary',
            text: 'Изм.',
            on: {
              click: (e) => {
                e.stopPropagation();
                openEditOrderModal(order);
              }
            }
          }),
          el('button', {
            className: 'btn-danger',
            text: 'Удал.',
            on: {
              click: (e) => {
                e.stopPropagation();
                openDeleteOrderModal(order);
              }
            }
          })
        ),
        el('div', {
          className: `date-tag ${isToday ? 'today' : ''}`,
          text: `Отгрузка: ${order.order_date}${isToday ? ' (сегодня)' : ''}`
        })
      )
    );

    let itemsContent;
    if (order.items.length === 0) {
      itemsContent = el('p', {
        attrs: { style: 'font-size:12px; color:#8b949e;' },
        text: 'Список позиций пуст — добавьте товар через верхнюю панель'
      });
    } else {
      itemsContent = el('ul', { className: 'items-list' },
        ...order.items.map((item) => {
          const topButtons = el('div', { className: 'item-top-buttons' },
            el('button', {
              className: 'btn-secondary',
              text: 'Изм.',
              on: {
                click: (e) => {
                  e.stopPropagation();
                  openEditItemModal(item);
                }
              }
            }),
            el('button', {
              className: 'btn-danger',
              text: 'Удал.',
              on: {
                click: (e) => {
                  e.stopPropagation();
                  deleteItem(item.id);
                }
              }
            })
          );

          const itemChildren = [
            el('div', { className: 'item-top-row' },
              el('div', { className: 'item-title' },
                el('strong', { text: item.product_name }),
                ' — ',
                el('strong', { text: `${item.quantity} ${item.product_unit}` }),
                ' ',
                el('span', { className: 'item-inline-id', text: `(${item.id})` })
              ),
              topButtons
            )
          ];

          if (otherOrders.length > 0) {
            const transferSelect = el('select', {
              attrs: { id: `transfer-order-${item.id}` },
              on: { click: (e) => e.stopPropagation() }
            },
              el('option', { attrs: { value: '' }, text: 'Перевести в другой заказ...' }),
              ...otherOrders.map((oo) =>
                el('option', {
                  attrs: { value: oo.id },
                  text: `${oo.customer_name} (${oo.order_date})`
                })
              )
            );

            itemChildren.push(
              el('div', { className: 'item-actions' },
                transferSelect,
                el('button', {
                  className: 'btn-secondary',
                  text: 'Перевести',
                  on: {
                    click: (e) => {
                      e.stopPropagation();
                      transferItem(item.id);
                    }
                  }
                })
              )
            );
          }

          return el('li', { className: 'item-row' }, ...itemChildren);
        })
      );
    }

    const itemsSection = el('div', { className: 'items-section' },
      el('strong', {
        attrs: { style: 'font-size:12px; display:block; margin-bottom:5px; color:#c9d1d9;' },
        text: `Позиции (${order.items.length}):`
      }),
      itemsContent
    );

    return el('div', {
      className: `order-card ${isSelected ? 'selected' : ''}`,
      on: {
        click: () => {
          if (selectedOrderId !== order.id) {
            selectedOrderId = order.id;
            updateGlobalAddBar();
            renderOrders();
          }
        }
      }
    }, header, itemsSection);
  });

  ordersContainer.replaceChildren(...cards);
}
function openCreateOrderModal() {
  const nameInput = el('input', {
    attrs: { type: 'text', placeholder: 'Например: Петров Сергей Алексеевич', required: '' }
  });
  const dateInput = el('input', {
    attrs: { type: 'date', value: state.currentDate, min: state.currentDate, required: '' }
  });

  const form = el('form', {
    className: 'modal-form',
    on: {
      submit: async (e) => {
        e.preventDefault();
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer_name: nameInput.value.trim(),
            order_date: dateInput.value
          })
        });
        const data = await res.json();
        if (res.ok) {
          selectedOrderId = data.id;
          closeModal();
          await loadState();
          showMessage(`Заказ ${data.id} создан и выбран.`, 'success');
        } else {
          showMessage(data.error, 'error');
        }
      }
    }
  },
    el('p', {
      attrs: { style: 'font-size:12.5px; color:#8b949e;' },
      text: 'Дата отгрузки не может быть раньше текущей системной даты склада.'
    }),
    el('label', {}, el('span', { text: 'ФИО заказчика:' }), nameInput),
    el('label', {}, el('span', { text: 'Дата отгрузки:' }), dateInput),
    el('div', { className: 'modal-footer' },
      el('button', { className: 'btn-secondary', attrs: { type: 'button' }, text: 'Отмена', on: { click: closeModal } }),
      el('button', { className: 'btn-primary', attrs: { type: 'submit' }, text: 'Создать заказ' })
    )
  );

  openModal('Оформление нового заказа', form);
  setTimeout(() => nameInput.focus(), 50);
}

openCreateOrderBtn.addEventListener('click', openCreateOrderModal);

function openEditOrderModal(order) {
  const nameInput = el('input', {
    attrs: { type: 'text', value: order.customer_name, required: '' }
  });
  const dateInput = el('input', {
    attrs: { type: 'date', value: order.order_date, min: state.currentDate, required: '' }
  });

  const form = el('form', {
    className: 'modal-form',
    on: {
      submit: async (e) => {
        e.preventDefault();
        const res = await fetch(`/api/orders/${order.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer_name: nameInput.value.trim(),
            order_date: dateInput.value
          })
        });
        const data = await res.json();
        if (res.ok) {
          closeModal();
          await loadState();
          showMessage('Данные заказа обновлены.', 'success');
        } else {
          showMessage(data.error, 'error');
        }
      }
    }
  },
    el('label', {}, el('span', { text: 'ФИО заказчика:' }), nameInput),
    el('label', {}, el('span', { text: 'Дата отгрузки:' }), dateInput),
    el('div', { className: 'modal-footer' },
      el('button', { className: 'btn-secondary', attrs: { type: 'button' }, text: 'Отмена', on: { click: closeModal } }),
      el('button', { className: 'btn-primary', attrs: { type: 'submit' }, text: 'Сохранить' })
    )
  );

  openModal(`Редактирование заказа (${order.id})`, form);
}

function openDeleteOrderModal(order) {
  const content = el('div', { className: 'modal-form' },
    el('p', {
      attrs: { style: 'font-size:13.5px; line-height:1.4;' },
      text: `Удалить заказ «${order.customer_name}» (${order.id})? Зарезервированные товары вернутся в свободный остаток.`
    }),
    el('div', { className: 'modal-footer' },
      el('button', { className: 'btn-secondary', attrs: { type: 'button' }, text: 'Отмена', on: { click: closeModal } }),
      el('button', {
        className: 'btn-danger',
        attrs: { type: 'button' },
        text: 'Удалить заказ',
        on: {
          click: async () => {
            const res = await fetch(`/api/orders/${order.id}`, { method: 'DELETE' });
            if (res.ok) {
              closeModal();
              await loadState();
              showMessage('Заказ удалён.', 'success');
            }
          }
        }
      })
    )
  );

  openModal('Подтверждение удаления', content);
}

function openEditItemModal(item) {
  const productSelect = el('select', { attrs: { required: '' } },
    ...state.products.map((p) => {
      const maxForThis = p.id === item.product_id ? p.available + item.quantity : p.available;
      const opt = el('option', {
        attrs: { value: p.id },
        text: `${p.name} (доступно: ${maxForThis} ${p.unit})`
      });
      if (p.id === item.product_id) opt.selected = true;
      return opt;
    })
  );

  const qtyInput = el('input', {
    attrs: { type: 'number', min: '1', step: '1', value: String(item.quantity), required: '' }
  });

  const form = el('form', {
    className: 'modal-form',
    on: {
      submit: async (e) => {
        e.preventDefault();
        const res = await fetch(`/api/items/${item.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_id: productSelect.value,
            quantity: Number(qtyInput.value)
          })
        });
        const data = await res.json();
        if (res.ok) {
          closeModal();
          await loadState();
          showMessage('Позиция заказа обновлена.', 'success');
        } else {
          showMessage(data.error, 'error');
        }
      }
    }
  },
    el('label', {}, el('span', { text: 'Товар из номенклатуры:' }), productSelect),
    el('label', {}, el('span', { text: 'Количество:' }), qtyInput),
    el('div', { className: 'modal-footer' },
      el('button', { className: 'btn-secondary', attrs: { type: 'button' }, text: 'Отмена', on: { click: closeModal } }),
      el('button', { className: 'btn-primary', attrs: { type: 'submit' }, text: 'Сохранить' })
    )
  );

  openModal(`Редактирование позиции (${item.id})`, form);
}

globalAddItemForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!selectedOrderId) {
    showMessage('Сначала выберите или создайте заказ.', 'error');
    return;
  }

  const res = await fetch(`/api/orders/${selectedOrderId}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      product_id: globalProductSelect.value,
      quantity: Number(globalQtyInput.value)
    })
  });
  const data = await res.json();
  if (res.ok) {
    globalQtyInput.value = '1';
    await loadState();
    showMessage(
      data.merged ? 'Количество объединено с существующей позицией.' : 'Позиция добавлена в выбранный заказ.',
      'success'
    );
  } else {
    showMessage(data.error, 'error');
  }
});

async function transferItem(itemId) {
  const select = document.getElementById(`transfer-order-${itemId}`);
  const targetOrderId = select ? select.value : '';
  if (!targetOrderId) {
    showMessage('Выберите заказ для перевода позиции.', 'error');
    return;
  }

  const res = await fetch(`/api/items/${itemId}/transfer`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target_order_id: targetOrderId })
  });
  const data = await res.json();
  if (res.ok) {
    await loadState();
    showMessage(
      data.merged ? 'Позиция переведена и объединена с таким же товаром.' : 'Позиция переведена в другой заказ.',
      'success'
    );
  } else {
    showMessage(data.error, 'error');
  }
}

async function deleteItem(itemId) {
  const res = await fetch(`/api/items/${itemId}`, { method: 'DELETE' });
  if (res.ok) {
    await loadState();
    showMessage('Позиция удалена из заказа.', 'success');
  }
}

nextDayBtn.addEventListener('click', async () => {
  const res = await fetch('/api/next-day', { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    await loadState();
    showMessage(
      `Наступил ${data.newDate}. Отгружено заказов: ${data.shippedOrdersCount}. Остатки склада пополнены.`,
      'success'
    );
  } else {
    showMessage(data.error, 'error');
  }
});

loadState();
