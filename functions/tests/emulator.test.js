'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { getApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '';
const emulatorAvailable = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(emulatorHost);
const integrationTest = emulatorAvailable ? test : test.skip;

integrationTest('order creation fails closed without a tracking secret', async () => {
  process.env.GCLOUD_PROJECT = 'demo-littlefin-stream';
  process.env.GOOGLE_CLOUD_PROJECT = 'demo-littlefin-stream';
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'demo-littlefin-stream' });
  const service = require('../service');
  const requestId = `missing-secret-${Date.now()}-123456789`;
  const request = {
    rawRequest: { method: 'POST', ip: `synthetic-missing-secret-${Date.now()}` },
    data: {
      requestId,
      customerName: 'Synthetic Secret Test',
      paymentMethod: 'Efectivo',
      items: [{ name: 'Netflix 1 Mes', quantity: 1 }],
    },
  };
  const firestore = getFirestore(getApp());
  const ordersBefore = await firestore.collection('orders').count().get();

  await assert.rejects(
    service.createOrder(request, ''),
    (error) => error.code === 'failed-precondition',
  );

  const idempotencyId = crypto.createHash('sha256').update(requestId).digest('hex');
  const idempotency = await firestore.collection('idempotency').doc(idempotencyId).get();
  const ordersAfter = await firestore.collection('orders').count().get();
  assert.equal(idempotency.exists, false);
  assert.equal(ordersAfter.data().count, ordersBefore.data().count);
});

integrationTest('Firestore emulator: order creation, idempotency, lookup and admin guard', async () => {
  process.env.GCLOUD_PROJECT = 'demo-littlefin-stream';
  process.env.GOOGLE_CLOUD_PROJECT = 'demo-littlefin-stream';
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'demo-littlefin-stream' });
  process.env.TRACKING_TOKEN_SECRET = 'local-only-test-secret-at-least-32-bytes';
  const service = require('../service');
  const catalog = await service.getStoreCatalog({
    rawRequest: { method: 'POST', ip: `synthetic-catalog-${Date.now()}` },
    data: {},
  });
  assert.equal(catalog.products.length, 34);
  assert.equal(catalog.products.every((product) => product.active), true);
  const request = {
    rawRequest: { method: 'POST' },
    data: {
      requestId: `integration-${Date.now()}-123456789`,
      customerName: 'Synthetic Test Customer',
      customerContact: `synthetic-${Date.now()}@example.test`,
      paymentMethod: 'Transferencia',
      items: [{ name: 'Netflix 1 Mes', quantity: 3, price: 1 }],
    },
  };

  const created = await service.createOrder(request);
  assert.match(created.order.folio, /^LF-\d{8}-\d{6}$/);
  assert.equal(created.order.orderStatus, 'PENDIENTE');
  assert.equal(created.order.paymentStatus, 'PENDIENTE');
  assert.equal(created.order.deliveryStatus, 'PENDIENTE');
  assert.equal(created.order.paymentMethod, 'Transferencia');
  assert.equal(created.order.subtotal, 330);
  assert.equal(created.order.discount, 16.5);
  assert.match(created.order.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(created.order.items, [
    { name: 'Netflix 1 Mes', unitPrice: 110, quantity: 3 },
  ]);
  assert.deepEqual(Object.keys(created), ['order', 'trackingToken']);
  assert.deepEqual(Object.keys(created.order), [
    'folio',
    'customerName',
    'paymentMethod',
    'items',
    'subtotal',
    'discount',
    'total',
    'orderStatus',
    'paymentStatus',
    'deliveryStatus',
    'createdAt',
  ]);

  const replay = await service.createOrder(request);
  assert.deepEqual(replay.order, created.order);
  assert.equal(replay.trackingToken, created.trackingToken);

  const status = await service.getOrderStatus({
    rawRequest: { method: 'POST' },
    data: { folio: created.order.folio, trackingToken: created.trackingToken },
  });
  assert.equal(status.folio, created.order.folio);
  assert.equal(status.customerName, 'Synthetic Test Customer');
  assert.deepEqual(status.items, created.order.items);
  assert.match(status.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(Object.keys(status), [
    'folio',
    'customerName',
    'paymentMethod',
    'items',
    'subtotal',
    'discount',
    'total',
    'orderStatus',
    'paymentStatus',
    'deliveryStatus',
    'createdAt',
  ]);
  await assert.rejects(
    service.getOrderStatus({
      rawRequest: { method: 'POST' },
      data: { folio: 'LF-00000000-000000', trackingToken: created.trackingToken },
    }),
    (error) => error.code === 'not-found',
  );

  const orderSnapshot = await getFirestore(getApp())
    .collection('orders')
    .where('folio', '==', created.order.folio)
    .limit(1)
    .get();
  const orderId = orderSnapshot.docs[0].id;

  const adminRequest = (data) => ({
    rawRequest: { method: 'POST' },
    auth: { uid: 'synthetic-admin', token: { admin: true } },
    data,
  });
  const foundOrder = await service.adminListOrders(adminRequest({
    search: created.order.folio,
  }));
  assert.equal(foundOrder.orders[0].folio, created.order.folio);
  const foundCustomer = await service.adminListCustomers(adminRequest({
    search: 'Synthetic Test Customer',
  }));
  assert.equal(foundCustomer.customers[0].name, 'Synthetic Test Customer');
  const foundByContact = await service.adminListCustomers(adminRequest({
    search: request.data.customerContact,
  }));
  assert.equal(foundByContact.customers[0].contact, request.data.customerContact);
  const dashboardBeforePayment = await service.adminDashboard(adminRequest({}));
  assert.equal(dashboardBeforePayment.orderCounts.PENDIENTE, 1);
  assert.equal(dashboardBeforePayment.totalOrders, 1);
  assert.equal(dashboardBeforePayment.paidOrders, 0);

  await service.adminUpdateOrder(adminRequest({
    orderId,
    updates: { paymentStatus: 'PAGADO' },
  }));
  const dashboardAfterPayment = await service.adminDashboard(adminRequest({}));
  assert.equal(dashboardAfterPayment.orderCounts.CONFIRMADO, 1);
  assert.equal(dashboardAfterPayment.paidOrders, 1);
  assert.equal(dashboardAfterPayment.salesMinor, 31350);
  const inventory = [];
  for (let index = 0; index < 3; index += 1) {
    inventory.push(await service.adminAddInventory(adminRequest({
      productName: 'Netflix 1 Mes',
      secret: `synthetic-delivery-secret-${index}`,
    })));
  }
  const partial = await service.adminAssignInventory(adminRequest({
    orderId,
    inventoryId: inventory[0].inventoryId,
  }));
  assert.equal(partial.deliveryStatus, 'EN_PROCESO');
  let finalDelivery;
  for (const item of inventory.slice(1)) {
    finalDelivery = await service.adminAssignInventory(adminRequest({
      orderId,
      inventoryId: item.inventoryId,
    }));
  }
  assert.equal(finalDelivery.deliveryStatus, 'ENTREGADO');
  assert.equal(finalDelivery.deliverySecret, 'synthetic-delivery-secret-2');
  const deliveryRetry = await service.adminAssignInventory(adminRequest({
    orderId,
    inventoryId: inventory[2].inventoryId,
  }));
  assert.deepEqual(deliveryRetry, finalDelivery);
  const inventoryList = await service.adminListInventory(adminRequest({}));
  assert.equal(
    Object.prototype.hasOwnProperty.call(inventoryList.inventory[0], 'secret'),
    false,
  );

  await service.adminSetProduct(adminRequest({
    name: 'Netflix 1 Mes',
    price: 115,
    active: true,
  }));
  const updatedCatalog = await service.getStoreCatalog({
    rawRequest: { method: 'POST', ip: `synthetic-catalog-updated-${Date.now()}` },
    data: {},
  });
  assert.equal(
    updatedCatalog.products.find((product) => product.name === 'Netflix 1 Mes').price,
    115,
  );

  await assert.rejects(
    service.adminDashboard({ rawRequest: { method: 'POST' }, data: {} }),
    (error) => error.code === 'permission-denied',
  );
});

integrationTest('Firestore emulator: public order creation is rate limited by client IP', async () => {
  process.env.GCLOUD_PROJECT = 'demo-littlefin-stream';
  process.env.GOOGLE_CLOUD_PROJECT = 'demo-littlefin-stream';
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'demo-littlefin-stream' });
  process.env.TRACKING_TOKEN_SECRET = 'local-only-test-secret-at-least-32-bytes';
  const service = require('../service');
  const ip = `synthetic-rate-limit-${Date.now()}`;

  for (let index = 0; index < 6; index += 1) {
    await service.createOrder({
      rawRequest: { method: 'POST', ip },
      data: {
        requestId: `rate-limit-${Date.now()}-${index}-123456789`,
        customerName: `Synthetic Customer ${index}`,
        paymentMethod: 'Efectivo',
        items: [{ name: 'Netflix 1 Mes', quantity: 1 }],
      },
    });
  }

  await assert.rejects(
    service.createOrder({
      rawRequest: { method: 'POST', ip },
      data: {
        requestId: `rate-limit-${Date.now()}-blocked-123456789`,
        customerName: 'Synthetic Blocked Customer',
        paymentMethod: 'Efectivo',
        items: [{ name: 'Netflix 1 Mes', quantity: 1 }],
      },
    }),
    (error) => error.code === 'resource-exhausted',
  );
});
