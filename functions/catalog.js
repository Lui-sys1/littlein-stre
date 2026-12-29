'use strict';

const PRODUCTS = Object.freeze([
  Object.freeze({ name: 'Netflix 1 Mes', price: 110 }),
  Object.freeze({ name: 'Spotify 1 Mes', price: 50 }),
  Object.freeze({ name: 'Disney+ 1 Mes', price: 70 }),
  Object.freeze({ name: 'Prime Video', price: 40 }),
  Object.freeze({ name: 'YouTube Premium', price: 65 }),
  Object.freeze({ name: 'Fox One', price: 65 }),
  Object.freeze({ name: 'HBO Estándar', price: 45 }),
  Object.freeze({ name: 'Apple TV', price: 45 }),
  Object.freeze({ name: 'VIX 1 Mes', price: 35 }),
  Object.freeze({ name: 'Crunchyroll', price: 45 }),
  Object.freeze({ name: 'Paramount+', price: 40 }),
  Object.freeze({ name: 'VIX 2 Meses', price: 60 }),
  Object.freeze({ name: 'Combo Streaming PRO', price: 199 }),
  Object.freeze({ name: 'Combo Entretenimiento', price: 139 }),
  Object.freeze({ name: 'Combo Sport', price: 240 }),
  Object.freeze({ name: 'Combo Arcoiris', price: 110 }),
  Object.freeze({ name: 'Combo Chico', price: 110 }),
  Object.freeze({ name: 'Combo Niño', price: 125 }),
  Object.freeze({ name: 'Combo Campana', price: 165 }),
  Object.freeze({ name: 'Combo Básico', price: 69 }),
  Object.freeze({ name: 'Free Fire - 100 diamantes + 10 bonus', price: 49 }),
  Object.freeze({ name: 'Free Fire - 310 diamantes + 31 bonus', price: 89 }),
  Object.freeze({ name: 'Free Fire - 520 diamantes + 52 bonus', price: 129 }),
  Object.freeze({ name: 'Free Fire - 1060 diamantes + 106 bonus', price: 229 }),
  Object.freeze({ name: 'Free Fire - 2180 diamantes + 218 bonus', price: 409 }),
  Object.freeze({ name: 'Free Fire - 5600 diamantes + 560 bonus', price: 979 }),
  Object.freeze({ name: 'Roblox - Tarjeta $260', price: 260 }),
  Object.freeze({ name: 'Roblox - Tarjeta $340', price: 340 }),
  Object.freeze({ name: 'PlayStation - Tarjeta $220', price: 220 }),
  Object.freeze({ name: 'PlayStation - Tarjeta $520', price: 520 }),
  Object.freeze({ name: 'Xbox - Game Pass', price: 530 }),
  Object.freeze({ name: 'Xbox - Tarjeta $260', price: 260 }),
  Object.freeze({ name: 'Google Play - Tarjeta $140', price: 140 }),
  Object.freeze({ name: 'Google Play - Tarjeta $360', price: 360 }),
]);

const CATALOG = new Map(PRODUCTS.map((product) => [product.name, product]));
const PAYMENT_METHODS = Object.freeze([
  'Transferencia',
  'Link de pago',
  'Efectivo',
]);

function calculateTotals(items) {
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalMinor = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity * 100,
    0,
  );
  const discountRate = quantity >= 6 ? 0.1 : quantity >= 3 ? 0.05 : 0;
  const discountMinor = Math.round(subtotalMinor * discountRate);
  return {
    quantity,
    subtotalMinor,
    discountMinor,
    totalMinor: subtotalMinor - discountMinor,
    discountRate,
  };
}

function normalizeOrderInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new TypeError('Invalid order request.');
  }

  const requestId = data.requestId;
  if (
    typeof requestId !== 'string' ||
    requestId.length < 16 ||
    requestId.length > 128 ||
    !/^[A-Za-z0-9._:-]+$/.test(requestId)
  ) {
    throw new TypeError('Invalid order request.');
  }

  const customerName = cleanText(data.customerName, 1, 80);
  const customerContact = data.customerContact === undefined
    ? ''
    : cleanText(data.customerContact, 3, 254);
  if (
    customerContact &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerContact) &&
    !/^\+?[0-9][0-9 ()-]{5,22}[0-9]$/.test(customerContact)
  ) {
    throw new TypeError('Invalid order request.');
  }
  const paymentMethod = cleanText(data.paymentMethod, 1, 32);
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new TypeError('Invalid order request.');
  }
  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 20) {
    throw new TypeError('Invalid order request.');
  }

  const quantities = new Map();
  for (const item of data.items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new TypeError('Invalid order request.');
    }
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const quantity = item.quantity;
    if (
      name.length < 1 ||
      name.length > 120 ||
      /[\u0000-\u001f\u007f]/.test(name) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    ) {
      throw new TypeError('Invalid order request.');
    }
    quantities.set(name, (quantities.get(name) || 0) + quantity);
  }

  const items = [...quantities.entries()]
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((left, right) => left.name.localeCompare(right.name));
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  if (totalQuantity > 100) {
    throw new TypeError('Invalid order request.');
  }

  return { requestId, customerName, customerContact, paymentMethod, items };
}

function cleanText(value, minLength, maxLength) {
  if (typeof value !== 'string') {
    throw new TypeError('Invalid order request.');
  }
  const result = value.trim();
  if (
    result.length < minLength ||
    result.length > maxLength ||
    /[\u0000-\u001f\u007f]/.test(result)
  ) {
    throw new TypeError('Invalid order request.');
  }
  return result;
}

module.exports = {
  CATALOG,
  PAYMENT_METHODS,
  PRODUCTS,
  calculateTotals,
  normalizeOrderInput,
};
