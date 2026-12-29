'use strict';

const crypto = require('node:crypto');
const { getApps, initializeApp } = require('firebase-admin/app');
const {
  AggregateField,
  FieldValue,
  Timestamp,
  getFirestore,
} = require('firebase-admin/firestore');
const { HttpsError } = require('firebase-functions/v2/https');
const { CATALOG, PRODUCTS, calculateTotals, normalizeOrderInput } = require('./catalog');

const app = getApps()[0] || initializeApp();
const db = getFirestore(app);
const MAX_PAGE_SIZE = 100;
const PUBLIC_RATE_LIMITS = Object.freeze({
  createOrder: Object.freeze({ maximum: 6, windowMs: 60_000 }),
  getOrderStatus: Object.freeze({ maximum: 30, windowMs: 60_000 }),
  getStoreCatalog: Object.freeze({ maximum: 120, windowMs: 60_000 }),
});
const DEFAULT_SETTINGS = Object.freeze({
  storeName: 'LITTLEFIN STREAM',
  supportContact: '',
  ordersEnabled: true,
  notice: '',
});

function safeSettings(value = {}) {
  return {
    storeName: value.storeName === undefined ? DEFAULT_SETTINGS.storeName : value.storeName,
    supportContact: value.supportContact === undefined
      ? DEFAULT_SETTINGS.supportContact
      : value.supportContact,
    ordersEnabled: value.ordersEnabled === undefined
      ? DEFAULT_SETTINGS.ordersEnabled
      : value.ordersEnabled,
    notice: value.notice === undefined ? DEFAULT_SETTINGS.notice : value.notice,
  };
}

function hash(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function productDocumentId(name) {
  return hash(name.trim().toLocaleLowerCase('en-US'));
}

function requirePost(request) {
  const method = request && request.rawRequest && request.rawRequest.method;
  if (method && method.toUpperCase() !== 'POST') {
    throw new HttpsError('invalid-argument', 'This operation requires POST.');
  }
}

function requireAdmin(request) {
  if (!request || !request.auth || !request.auth.token || request.auth.token.admin !== true) {
    throw new HttpsError('permission-denied', 'Administrator access is required.');
  }
  return request.auth.uid;
}

async function enforcePublicRateLimit(request, action) {
  const policy = PUBLIC_RATE_LIMITS[action];
  if (!policy) throw new HttpsError('internal', 'Rate limit policy is unavailable.');

  const requestIp = request && request.rawRequest && request.rawRequest.ip;
  const identity = typeof requestIp === 'string' && requestIp.trim()
    ? requestIp.trim().slice(0, 128)
    : request && request.auth && typeof request.auth.uid === 'string'
      ? request.auth.uid
      : 'unknown';
  const bucketId = hash(`public-rate:v1:${action}:${identity}`);
  const rateRef = db.collection('rateLimits').doc(bucketId);
  const now = Date.now();

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(rateRef);
    const previous = snapshot.exists ? snapshot.data() : {};
    const isCurrentWindow = Number.isSafeInteger(previous.windowStart)
      && now >= previous.windowStart
      && now - previous.windowStart < policy.windowMs;
    const windowStart = isCurrentWindow ? previous.windowStart : now;
    const count = isCurrentWindow && Number.isSafeInteger(previous.count)
      ? previous.count
      : 0;

    if (count >= policy.maximum) {
      throw new HttpsError(
        'resource-exhausted',
        'Too many requests. Try again later.',
      );
    }

    transaction.set(rateRef, {
      action,
      windowStart,
      count: count + 1,
      expiresAt: Timestamp.fromMillis(windowStart + policy.windowMs * 2),
      updatedAt: Timestamp.fromMillis(now),
    });
  });
}

function recordAudit(transaction, actorUid, action, targetId) {
  transaction.set(db.collection('audit').doc(), {
    actorUid,
    action,
    targetId,
    createdAt: FieldValue.serverTimestamp(),
  });
}

function cleanString(value, minLength, maxLength, fieldName) {
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', `Invalid ${fieldName}.`);
  }
  const result = value.trim();
  if (
    result.length < minLength ||
    result.length > maxLength ||
    /[\u0000-\u001f\u007f]/.test(result)
  ) {
    throw new HttpsError('invalid-argument', `Invalid ${fieldName}.`);
  }
  return result;
}

function validateId(value, fieldName) {
  const id = cleanString(value, 1, 150, fieldName);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new HttpsError('invalid-argument', `Invalid ${fieldName}.`);
  }
  return id;
}

function pageSize(value) {
  if (value === undefined) return 50;
  if (!Number.isInteger(value) || value < 1 || value > MAX_PAGE_SIZE) {
    throw new HttpsError('invalid-argument', 'Invalid page size.');
  }
  return value;
}

function toMillis(value) {
  return value && typeof value.toMillis === 'function' ? value.toMillis() : null;
}

function toIsoString(value) {
  return value && typeof value.toDate === 'function'
    ? value.toDate().toISOString()
    : null;
}

function safeOrder(order, id) {
  return {
    orderId: id,
    folio: order.folio,
    status: order.status,
    paymentStatus: order.paymentStatus,
    deliveryStatus: order.deliveryStatus,
    paymentMethod: order.paymentMethod,
    items: order.items,
    quantity: order.quantity,
    subtotalMinor: order.subtotalMinor,
    discountMinor: order.discountMinor,
    totalMinor: order.totalMinor,
    createdAt: toMillis(order.createdAt),
    updatedAt: toMillis(order.updatedAt),
  };
}

function customerSafeOrder(order) {
  return {
    folio: order.folio,
    customerName: order.customer.name,
    paymentMethod: order.paymentMethod,
    items: order.items.map((item) => ({
      name: item.name,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    })),
    subtotal: Number((order.subtotalMinor / 100).toFixed(2)),
    discount: Number((order.discountMinor / 100).toFixed(2)),
    total: Number((order.totalMinor / 100).toFixed(2)),
    orderStatus: order.status,
    paymentStatus: order.paymentStatus,
    deliveryStatus: order.deliveryStatus,
    createdAt: toIsoString(order.createdAt),
  };
}

function adminOrder(order, id) {
  return {
    ...safeOrder(order, id),
    customer: order.customer,
  };
}

function requireTrackingSecret(secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new HttpsError(
      'failed-precondition',
      'Order tracking is not configured.',
    );
  }
  return secret;
}

function createTrackingToken(secret, orderId, idempotencyHash) {
  return crypto
    .createHmac('sha256', secret)
    .update(`littlefin:tracking:v1:${orderId}:${idempotencyHash}`)
    .digest('base64url');
}

async function createOrder(request, trackingSecret = process.env.TRACKING_TOKEN_SECRET) {
  requirePost(request);
  let input;
  try {
    input = normalizeOrderInput(request && request.data);
  } catch (_error) {
    throw new HttpsError(
      'invalid-argument',
      'Provide a request ID, customer name, payment method, and valid items.',
    );
  }
  const secret = requireTrackingSecret(trackingSecret);
  await enforcePublicRateLimit(request, 'createOrder');
  const idempotencyHash = hash(input.requestId);
  const requestHash = hash(JSON.stringify({
    customerName: input.customerName,
    customerContact: input.customerContact,
    paymentMethod: input.paymentMethod,
    items: input.items,
  }));
  const orderRef = db.collection('orders').doc();
  const idempotencyRef = db.collection('idempotency').doc(idempotencyHash);
  const customerId = input.customerContact
    ? hash(input.customerContact.toLocaleLowerCase('en-US'))
    : hash(`request:${idempotencyHash}`);
  const customerRef = db.collection('customers').doc(customerId);
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const counterRef = db.collection('metadata').doc(`orderCounter-${day}`);
  const settingsRef = db.collection('settings').doc('public');
  const productRefs = input.items.map((item) =>
    db.collection('products').doc(productDocumentId(item.name)),
  );
  const auditRef = db.collection('audit').doc();
  let result;

  await db.runTransaction(async (transaction) => {
    const idempotencySnapshot = await transaction.get(idempotencyRef);
    if (idempotencySnapshot.exists) {
      const previous = idempotencySnapshot.data();
      if (previous.requestHash !== requestHash) {
        throw new HttpsError(
          'already-exists',
          'This idempotency key was already used for a different order.',
        );
      }
      const previousOrderRef = db.collection('orders').doc(previous.orderId);
      const previousOrderSnapshot = await transaction.get(previousOrderRef);
      if (!previousOrderSnapshot.exists) {
        throw new HttpsError('internal', 'The previous order is unavailable.');
      }
      const order = previousOrderSnapshot.data();
      const trackingToken = createTrackingToken(secret, previous.orderId, idempotencyHash);
      if (hash(trackingToken) !== order.trackingTokenHash) {
        throw new HttpsError('internal', 'The previous order is unavailable.');
      }
      result = { order: customerSafeOrder(order), trackingToken };
      return;
    }

    const settingsSnapshot = await transaction.get(settingsRef);
    const settings = { ...DEFAULT_SETTINGS, ...(settingsSnapshot.exists ? settingsSnapshot.data() : {}) };
    if (settings.ordersEnabled !== true) {
      throw new HttpsError('failed-precondition', 'Order creation is temporarily unavailable.');
    }

    const productSnapshots = [];
    for (const productRef of productRefs) {
      productSnapshots.push(await transaction.get(productRef));
    }
    const items = input.items.map((item, index) => {
      const override = productSnapshots[index].exists
        ? productSnapshots[index].data()
        : null;
      const base = CATALOG.get(item.name);
      if (override && override.active !== true) {
        throw new HttpsError('failed-precondition', 'One or more products are unavailable.');
      }
      const product = override
        ? { name: override.name, price: override.price }
        : base;
      if (
        !product ||
        product.name !== item.name ||
        !Number.isSafeInteger(product.price) ||
        product.price < 1 ||
        product.price > 10000000
      ) {
        throw new HttpsError('invalid-argument', 'One or more products are unavailable.');
      }
      return {
        name: product.name,
        quantity: item.quantity,
        unitPrice: product.price,
      };
    });
    const totals = calculateTotals(items);
    const [customerSnapshot, counterSnapshot] = await Promise.all([
      transaction.get(customerRef),
      transaction.get(counterRef),
    ]);
    const nextSequence = (counterSnapshot.exists ? counterSnapshot.data().value : 0) + 1;
    const folio = `LF-${day}-${String(nextSequence).padStart(6, '0')}`;
    const trackingToken = createTrackingToken(secret, orderRef.id, idempotencyHash);
    const now = Timestamp.now();
    const order = {
      folio,
      customer: {
        name: input.customerName,
        contact: input.customerContact,
        customerId,
      },
      paymentMethod: input.paymentMethod,
      items,
      quantity: totals.quantity,
      subtotalMinor: totals.subtotalMinor,
      discountMinor: totals.discountMinor,
      totalMinor: totals.totalMinor,
      discountRate: totals.discountRate,
      status: 'PENDIENTE',
      paymentStatus: 'PENDIENTE',
      deliveryStatus: 'PENDIENTE',
      trackingTokenHash: hash(trackingToken),
      createdAt: now,
      updatedAt: now,
    };

    transaction.create(orderRef, order);
    transaction.create(idempotencyRef, {
      requestHash,
      orderId: orderRef.id,
      createdAt: now,
    });
    transaction.set(counterRef, { value: nextSequence, updatedAt: now });
    transaction.set(customerRef, {
      name: input.customerName,
      contact: input.customerContact,
      orderCount: (customerSnapshot.exists ? customerSnapshot.data().orderCount || 0 : 0) + 1,
      lastOrderId: orderRef.id,
      lastOrderAt: now,
      createdAt: customerSnapshot.exists
        ? customerSnapshot.data().createdAt || now
        : now,
      updatedAt: now,
    });
    transaction.create(auditRef, {
      actorUid: null,
      action: 'order.created',
      targetId: orderRef.id,
      createdAt: now,
    });
    result = { order: customerSafeOrder(order), trackingToken };
  });
  return result;
}

async function getOrderStatus(request) {
  requirePost(request);
  const data = (request && request.data) || {};
  const token = data.trackingToken;
  const folio = data.folio;
  if (
    typeof token !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(token) ||
    typeof folio !== 'string' ||
    !/^LF-\d{8}-\d{6}$/.test(folio)
  ) {
    throw new HttpsError('invalid-argument', 'Provide a valid folio and tracking token.');
  }
  await enforcePublicRateLimit(request, 'getOrderStatus');
  const snapshot = await db.collection('orders')
    .where('trackingTokenHash', '==', hash(token))
    .limit(1)
    .get();
  if (snapshot.empty) {
    throw new HttpsError('not-found', 'Order not found.');
  }
  const orderDocument = snapshot.docs[0];
  const order = orderDocument.data();
  if (order.folio !== folio) throw new HttpsError('not-found', 'Order not found.');
  return customerSafeOrder(order);
}

async function getStoreCatalog(request) {
  requirePost(request);
  await enforcePublicRateLimit(request, 'getStoreCatalog');
  const snapshot = await db.collection('products').get();
  const overrides = new Map(snapshot.docs.map(document => [document.id, document.data()]));

  return {
    products: PRODUCTS.map(product => {
      const override = overrides.get(productDocumentId(product.name));
      return {
        name: product.name,
        price: override ? override.price : product.price,
        active: override ? override.active === true : true,
      };
    }),
  };
}

async function adminDashboard(request) {
  requirePost(request);
  requireAdmin(request);
  const statusNames = ['PENDIENTE', 'CONFIRMADO', 'EN_PROCESO', 'ENTREGADO', 'CANCELADO'];
  const [
    countSnapshots,
    totalOrders,
    paidOrders,
    deliveredOrders,
    sales,
    recent,
    customerCount,
  ] = await Promise.all([
    Promise.all(statusNames.map((status) =>
      db.collection('orders').where('status', '==', status).count().get(),
    )),
    db.collection('orders').count().get(),
    db.collection('orders').where('paymentStatus', '==', 'PAGADO').count().get(),
    db.collection('orders').where('deliveryStatus', '==', 'ENTREGADO').count().get(),
    db.collection('orders')
      .where('paymentStatus', '==', 'PAGADO')
      .aggregate({ totalMinor: AggregateField.sum('totalMinor') })
      .get(),
    db.collection('orders').orderBy('createdAt', 'desc').limit(10).get(),
    db.collection('customers').count().get(),
  ]);
  return {
    orderCounts: Object.fromEntries(
      statusNames.map((status, index) => [status, countSnapshots[index].data().count]),
    ),
    totalOrders: totalOrders.data().count,
    paidOrders: paidOrders.data().count,
    deliveredOrders: deliveredOrders.data().count,
    salesMinor: sales.data().totalMinor || 0,
    customerCount: customerCount.data().count,
    recentOrders: recent.docs.map((document) => adminOrder(document.data(), document.id)),
  };
}

async function adminListOrders(request) {
  requirePost(request);
  requireAdmin(request);
  const data = (request && request.data) || {};
  const limit = pageSize(data.limit);
  const search = data.search === undefined
    ? ''
    : cleanString(data.search, 1, 120, 'order search');
  if (search && data.status !== undefined) {
    throw new HttpsError('invalid-argument', 'Search cannot be combined with a status filter.');
  }
  let query = db.collection('orders');
  if (search) {
    query = search.startsWith('LF-')
      ? query.where('folio', '==', search)
      : query.where('customer.name', '==', search);
  } else if (data.status !== undefined) {
    const status = cleanString(data.status, 1, 32, 'status');
    if (!['PENDIENTE', 'CONFIRMADO', 'EN_PROCESO', 'ENTREGADO', 'CANCELADO'].includes(status)) {
      throw new HttpsError('invalid-argument', 'Invalid status.');
    }
    query = query.where('status', '==', status);
  } else {
    query = query.orderBy('createdAt', 'desc');
  }
  if (data.after !== undefined) {
    const after = validateId(data.after, 'cursor');
    const cursor = await db.collection('orders').doc(after).get();
    if (!cursor.exists) throw new HttpsError('invalid-argument', 'Invalid cursor.');
    query = query.startAfter(cursor);
  }
  query = query.limit(limit);
  const snapshot = await query.get();
  return {
    orders: snapshot.docs.map((document) => adminOrder(document.data(), document.id)),
    nextCursor: snapshot.size === limit ? snapshot.docs[snapshot.size - 1].id : null,
  };
}

async function adminUpdateOrder(request) {
  requirePost(request);
  const actorUid = requireAdmin(request);
  const data = (request && request.data) || {};
  const orderId = validateId(data.orderId, 'order ID');
  const updates = data.updates;
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw new HttpsError('invalid-argument', 'Invalid order updates.');
  }
  const allowedFields = ['paymentStatus', 'deliveryStatus'];
  if (Object.keys(updates).length < 1 || Object.keys(updates).some((key) => !allowedFields.includes(key))) {
    throw new HttpsError('invalid-argument', 'Invalid order updates.');
  }
  if (
    updates.paymentStatus !== undefined &&
    !['PENDIENTE', 'PAGADO', 'FALLIDO', 'REEMBOLSADO'].includes(updates.paymentStatus)
  ) {
    throw new HttpsError('invalid-argument', 'Invalid payment status.');
  }
  if (
    updates.deliveryStatus !== undefined &&
    !['PENDIENTE', 'EN_PROCESO', 'CANCELADO'].includes(updates.deliveryStatus)
  ) {
    throw new HttpsError('invalid-argument', 'Invalid delivery status.');
  }
  const orderRef = db.collection('orders').doc(orderId);
  let result;
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    if (!snapshot.exists) throw new HttpsError('not-found', 'Order not found.');
    const order = snapshot.data();
    if (updates.paymentStatus !== undefined && updates.paymentStatus !== order.paymentStatus) {
      if (
        order.paymentStatus === 'REEMBOLSADO' ||
        (order.paymentStatus === 'PAGADO' && updates.paymentStatus !== 'REEMBOLSADO') ||
        (order.paymentStatus !== 'PAGADO' && updates.paymentStatus === 'REEMBOLSADO')
      ) {
        throw new HttpsError('failed-precondition', 'The payment status transition is not allowed.');
      }
    }
    if (
      updates.deliveryStatus !== undefined &&
      (order.deliveryStatus === 'ENTREGADO' || order.deliveryStatus === 'EN_PROCESO')
    ) {
      throw new HttpsError(
        'failed-precondition',
        'Delivery cannot be changed after fulfillment has started.',
      );
    }
    if (
      updates.deliveryStatus === 'EN_PROCESO' &&
      order.paymentStatus !== 'PAGADO'
    ) {
      throw new HttpsError(
        'failed-precondition',
        'Payment must be marked paid before delivery starts.',
      );
    }
    const patch = { updatedAt: Timestamp.now() };
    if (updates.paymentStatus !== undefined) patch.paymentStatus = updates.paymentStatus;
    if (updates.deliveryStatus !== undefined) patch.deliveryStatus = updates.deliveryStatus;
    if (patch.deliveryStatus === 'CANCELADO' || order.status === 'CANCELADO') {
      patch.status = 'CANCELADO';
    } else if (patch.deliveryStatus === 'EN_PROCESO') {
      patch.status = 'EN_PROCESO';
    } else if (updates.paymentStatus === 'PAGADO' && order.status === 'PENDIENTE') {
      patch.status = 'CONFIRMADO';
    }
    transaction.update(orderRef, patch);
    recordAudit(transaction, actorUid, 'order.updated', orderId);
    result = adminOrder({ ...order, ...patch }, orderId);
  });
  return result;
}

async function adminListCustomers(request) {
  requirePost(request);
  requireAdmin(request);
  const data = (request && request.data) || {};
  const limit = pageSize(data.limit);
  const search = data.search === undefined
    ? ''
    : cleanString(data.search, 1, 254, 'customer search');
  let documents;

  if (search) {
    const contactId = hash(search.toLocaleLowerCase('en-US'));
    const contactMatch = await db.collection('customers').doc(contactId).get();
    if (contactMatch.exists) {
      documents = [contactMatch];
    } else {
      const matches = await db.collection('customers')
        .where('name', '==', search)
        .limit(limit)
        .get();
      documents = matches.docs;
    }
  } else {
    const snapshot = await db.collection('customers')
      .orderBy('lastOrderAt', 'desc')
      .limit(limit)
      .get();
    documents = snapshot.docs;
  }

  return {
    customers: documents.map((document) => ({
      customerId: document.id,
      name: document.data().name,
      contact: document.data().contact,
      orderCount: document.data().orderCount,
      lastOrderId: document.data().lastOrderId,
      lastOrderAt: toMillis(document.data().lastOrderAt),
    })),
  };
}

async function adminGetCustomer(request) {
  requirePost(request);
  requireAdmin(request);
  const customerId = validateId(request && request.data && request.data.customerId, 'customer ID');
  const snapshot = await db.collection('customers').doc(customerId).get();
  if (!snapshot.exists) throw new HttpsError('not-found', 'Customer not found.');
  const customer = snapshot.data();
  return {
    customerId,
    name: customer.name,
    contact: customer.contact,
    orderCount: customer.orderCount,
    lastOrderId: customer.lastOrderId,
    lastOrderAt: toMillis(customer.lastOrderAt),
  };
}

async function adminListProducts(request) {
  requirePost(request);
  requireAdmin(request);
  const snapshot = await db.collection('products').get();
  const overrides = new Map(snapshot.docs.map((document) => [document.id, document.data()]));
  const products = new Map();
  for (const product of PRODUCTS) {
    const override = overrides.get(productDocumentId(product.name));
    products.set(productDocumentId(product.name), {
      name: product.name,
      price: override ? override.price : product.price,
      active: override ? override.active === true : true,
      custom: false,
    });
  }
  for (const [id, product] of overrides) {
    if (!products.has(id)) {
      products.set(id, {
        name: product.name,
        price: product.price,
        active: product.active === true,
        custom: true,
      });
    }
  }
  return { products: [...products.values()] };
}

async function adminSetProduct(request) {
  requirePost(request);
  const actorUid = requireAdmin(request);
  const data = (request && request.data) || {};
  const suppliedName = cleanString(data.name, 1, 120, 'product name');
  if (!Number.isSafeInteger(data.price) || data.price < 1 || data.price > 10000000) {
    throw new HttpsError('invalid-argument', 'Invalid product price.');
  }
  if (data.active !== undefined && typeof data.active !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Invalid product availability.');
  }
  const base = CATALOG.get(suppliedName) || PRODUCTS.find(
    (product) =>
      product.name.toLocaleLowerCase('en-US') === suppliedName.toLocaleLowerCase('en-US'),
  );
  const name = base ? base.name : suppliedName;
  const active = data.active === undefined ? true : data.active;
  const productRef = db.collection('products').doc(productDocumentId(name));
  await db.runTransaction(async (transaction) => {
    transaction.set(productRef, {
      name,
      price: data.price,
      active,
      custom: !base,
      updatedAt: FieldValue.serverTimestamp(),
    });
    recordAudit(transaction, actorUid, 'product.set', productRef.id);
  });
  return { name, price: data.price, active, custom: !base };
}

async function adminGetSettings(request) {
  requirePost(request);
  requireAdmin(request);
  const snapshot = await db.collection('settings').doc('public').get();
  return { settings: safeSettings(snapshot.exists ? snapshot.data() : {}) };
}

async function adminSetSettings(request) {
  requirePost(request);
  const actorUid = requireAdmin(request);
  const data = (request && request.data) || {};
  const updates = data.settings;
  const allowed = ['storeName', 'supportContact', 'ordersEnabled', 'notice'];
  if (
    !updates ||
    typeof updates !== 'object' ||
    Array.isArray(updates) ||
    Object.keys(updates).length < 1 ||
    Object.keys(updates).some((key) => !allowed.includes(key))
  ) {
    throw new HttpsError('invalid-argument', 'Invalid settings.');
  }
  const patch = {};
  if (updates.storeName !== undefined) patch.storeName = cleanString(updates.storeName, 1, 80, 'store name');
  if (updates.supportContact !== undefined) patch.supportContact = cleanString(updates.supportContact, 0, 254, 'support contact');
  if (updates.notice !== undefined) patch.notice = cleanString(updates.notice, 0, 500, 'notice');
  if (updates.ordersEnabled !== undefined) {
    if (typeof updates.ordersEnabled !== 'boolean') {
      throw new HttpsError('invalid-argument', 'Invalid order setting.');
    }
    patch.ordersEnabled = updates.ordersEnabled;
  }
  const settingsRef = db.collection('settings').doc('public');
  let settings;
  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(settingsRef);
    settings = { ...DEFAULT_SETTINGS, ...(existing.exists ? existing.data() : {}), ...patch };
    transaction.set(settingsRef, { ...patch, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    recordAudit(transaction, actorUid, 'settings.updated', 'public');
  });
  return { settings: safeSettings(settings) };
}

async function adminListInventory(request) {
  requirePost(request);
  requireAdmin(request);
  const data = (request && request.data) || {};
  let query = db.collection('inventory');
  if (data.status !== undefined) {
    const status = cleanString(data.status, 1, 24, 'inventory status');
    if (!['available', 'assigned'].includes(status)) {
      throw new HttpsError('invalid-argument', 'Invalid inventory status.');
    }
    query = query.where('status', '==', status);
  }
  const snapshot = await query.limit(pageSize(data.limit)).get();
  return {
    inventory: snapshot.docs.map((document) => ({
      inventoryId: document.id,
      productName: document.data().productName,
      status: document.data().status,
      assignedOrderId: document.data().assignedOrderId || null,
      createdAt: toMillis(document.data().createdAt),
    })),
  };
}

async function adminAddInventory(request) {
  requirePost(request);
  const actorUid = requireAdmin(request);
  const data = (request && request.data) || {};
  const productName = cleanString(data.productName, 1, 120, 'product name');
  const secret = cleanString(data.secret, 1, 5000, 'inventory secret');
  const inventoryRef = db.collection('inventory').doc();
  await db.runTransaction(async (transaction) => {
    transaction.create(inventoryRef, {
      productName,
      secret,
      status: 'available',
      createdAt: FieldValue.serverTimestamp(),
      createdBy: actorUid,
    });
    recordAudit(transaction, actorUid, 'inventory.added', inventoryRef.id);
  });
  return { inventoryId: inventoryRef.id, productName, status: 'available' };
}

async function adminAssignInventory(request) {
  requirePost(request);
  const actorUid = requireAdmin(request);
  const data = (request && request.data) || {};
  const orderId = validateId(data.orderId, 'order ID');
  const inventoryId = validateId(data.inventoryId, 'inventory ID');
  const orderRef = db.collection('orders').doc(orderId);
  const inventoryRef = db.collection('inventory').doc(inventoryId);
  let result;
  await db.runTransaction(async (transaction) => {
    const [orderSnapshot, inventorySnapshot] = await Promise.all([
      transaction.get(orderRef),
      transaction.get(inventoryRef),
    ]);
    if (!orderSnapshot.exists) throw new HttpsError('not-found', 'Order not found.');
    if (!inventorySnapshot.exists) throw new HttpsError('not-found', 'Inventory item not found.');
    const order = orderSnapshot.data();
    const inventory = inventorySnapshot.data();
    if (inventory.status === 'assigned' && inventory.assignedOrderId === orderId) {
      result = {
        orderId,
        folio: order.folio,
        status: order.status,
        deliveryStatus: order.deliveryStatus,
        deliverySecret: inventory.secret,
      };
      return;
    }
    if (order.paymentStatus !== 'PAGADO') {
      throw new HttpsError('failed-precondition', 'Payment must be marked paid before delivery.');
    }
    if (
      order.status === 'CANCELADO' ||
      order.deliveryStatus === 'CANCELADO' ||
      order.deliveryStatus === 'ENTREGADO' ||
      inventory.status !== 'available'
    ) {
      throw new HttpsError('failed-precondition', 'The order or inventory item is unavailable.');
    }
    const matchingLine = order.items.find((item) => item.name === inventory.productName);
    if (!matchingLine) {
      throw new HttpsError('failed-precondition', 'Inventory item does not match this order.');
    }
    const assignedSnapshot = await transaction.get(
      db.collection('inventory').where('assignedOrderId', '==', orderId),
    );
    const assignedCounts = new Map();
    for (const assigned of assignedSnapshot.docs) {
      const name = assigned.data().productName;
      assignedCounts.set(name, (assignedCounts.get(name) || 0) + 1);
    }
    const matchingAssignedCount = (assignedCounts.get(inventory.productName) || 0) + 1;
    if (matchingAssignedCount > matchingLine.quantity) {
      throw new HttpsError('failed-precondition', 'This order already has enough matching inventory.');
    }
    assignedCounts.set(inventory.productName, matchingAssignedCount);
    const fullyAssigned = order.items.every(
      (item) => (assignedCounts.get(item.name) || 0) >= item.quantity,
    );
    const now = Timestamp.now();
    transaction.update(orderRef, {
      status: fullyAssigned ? 'ENTREGADO' : 'EN_PROCESO',
      deliveryStatus: fullyAssigned ? 'ENTREGADO' : 'EN_PROCESO',
      updatedAt: now,
    });
    transaction.update(inventoryRef, {
      status: 'assigned',
      assignedOrderId: orderId,
      assignedAt: now,
    });
    recordAudit(transaction, actorUid, 'inventory.assigned', inventoryId);
    result = {
      orderId,
      folio: order.folio,
      status: fullyAssigned ? 'ENTREGADO' : 'EN_PROCESO',
      deliveryStatus: fullyAssigned ? 'ENTREGADO' : 'EN_PROCESO',
      deliverySecret: inventory.secret,
    };
  });
  return result;
}

module.exports = {
  createOrder,
  getOrderStatus,
  getStoreCatalog,
  adminDashboard,
  adminListOrders,
  adminUpdateOrder,
  adminListCustomers,
  adminGetCustomer,
  adminListProducts,
  adminSetProduct,
  adminGetSettings,
  adminSetSettings,
  adminListInventory,
  adminAddInventory,
  adminAssignInventory,
};
