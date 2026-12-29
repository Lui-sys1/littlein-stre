'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  CATALOG,
  PAYMENT_METHODS,
  PRODUCTS,
  calculateTotals,
  normalizeOrderInput,
} = require('../catalog');

test('server catalog includes all current storefront products and prices', () => {
  assert.equal(PRODUCTS.length, 34);
  assert.equal(CATALOG.get('Netflix 1 Mes').price, 110);
  assert.equal(CATALOG.get('Google Play - Tarjeta $360').price, 360);
  assert.equal(CATALOG.get('Free Fire - 5600 diamantes + 560 bonus').price, 979);
});

test('every agregarCarrito name and price matches the server catalog', () => {
  const indexHtml = fs.readFileSync(
    path.join(__dirname, '..', '..', 'index.html'),
    'utf8',
  );
  const calls = [...indexHtml.matchAll(
    /agregarCarrito\(\s*'([^']+)'\s*,\s*(\d+)\s*\)/g,
  )].map(([, name, price]) => [name, Number(price)]);

  assert.equal(calls.length, PRODUCTS.length);
  for (const [name, price] of calls) {
    assert.equal(CATALOG.get(name)?.price, price, `${name} price`);
  }
});

test('discount thresholds use total item quantity and round to minor units', () => {
  const oneItem = calculateTotals([{ quantity: 1, unitPrice: 49 }]);
  const fiveItems = calculateTotals([{ quantity: 5, unitPrice: 49 }]);
  const sixItems = calculateTotals([{ quantity: 6, unitPrice: 49 }]);
  assert.deepEqual(
    [oneItem.discountRate, fiveItems.discountRate, sixItems.discountRate],
    [0, 0.05, 0.1],
  );
  assert.equal(fiveItems.discountMinor, 1225);
  assert.equal(sixItems.discountMinor, 2940);
});

test('order normalization ignores browser prices and merges duplicate lines', () => {
  const input = normalizeOrderInput({
    requestId: 'checkout-session-12345',
    customerName: ' Ada Customer ',
    customerContact: ' ada@example.test ',
    paymentMethod: 'Transferencia',
    items: [
      { name: 'Netflix 1 Mes', quantity: 1, price: 1 },
      { name: 'Netflix 1 Mes', quantity: 2, price: 999999 },
    ],
  });
  assert.equal(input.paymentMethod, 'Transferencia');
  assert.deepEqual(input.items, [{ name: 'Netflix 1 Mes', quantity: 3 }]);
  const serverItems = input.items.map((item) => ({
    ...item,
    unitPrice: CATALOG.get(item.name).price,
  }));
  assert.equal(calculateTotals(serverItems).subtotalMinor, 33000);
});

test('invalid names, quantities and customer fields are rejected', () => {
  const valid = {
    requestId: 'checkout-session-12345',
    customerName: 'Ada Customer',
    customerContact: 'ada@example.test',
    paymentMethod: 'Efectivo',
    items: [{ name: 'Netflix 1 Mes', quantity: 1 }],
  };
  assert.throws(() => normalizeOrderInput({ ...valid, items: [{ name: '', quantity: 1 }] }));
  assert.throws(() => normalizeOrderInput({ ...valid, items: [{ name: 'Netflix 1 Mes', quantity: 0 }] }));
  assert.throws(() => normalizeOrderInput({ ...valid, customerName: '' }));
  assert.throws(() => normalizeOrderInput({ ...valid, paymentMethod: '<script>' }));
  assert.throws(() => normalizeOrderInput({ ...valid, paymentMethod: 'manual_transfer' }));
  assert.throws(() => normalizeOrderInput({ ...valid, customerContact: 'not contact data' }));
  assert.throws(() => {
    const { paymentMethod, ...withoutPaymentMethod } = valid;
    normalizeOrderInput(withoutPaymentMethod);
  });
  const withoutContact = normalizeOrderInput({ ...valid, customerContact: undefined });
  assert.equal(withoutContact.customerContact, '');
});

test('only the existing payment methods are accepted', () => {
  assert.deepEqual(PAYMENT_METHODS, ['Transferencia', 'Link de pago', 'Efectivo']);
  for (const paymentMethod of PAYMENT_METHODS) {
    assert.equal(
      normalizeOrderInput({
        requestId: 'checkout-session-12345',
        customerName: 'Ada Customer',
        paymentMethod,
        items: [{ name: 'Netflix 1 Mes', quantity: 1 }],
      }).paymentMethod,
      paymentMethod,
    );
  }
});
