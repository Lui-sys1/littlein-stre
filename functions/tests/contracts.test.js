'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const functions = require('../index');
const service = require('../service');

const callableNames = [
  'createOrder',
  'getOrderStatus',
  'getStoreCatalog',
  'adminDashboard',
  'adminListOrders',
  'adminUpdateOrder',
  'adminListCustomers',
  'adminGetCustomer',
  'adminListProducts',
  'adminSetProduct',
  'adminGetSettings',
  'adminSetSettings',
  'adminListInventory',
  'adminAddInventory',
  'adminAssignInventory',
];
const firestoreEmulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '';
const emulatorTest = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(firestoreEmulatorHost)
  ? test
  : test.skip;
const functionsEmulator = require('../../firebase.json').emulators.functions;
const functionsBaseUrl = `http://${functionsEmulator.host}:${functionsEmulator.port}`
  + '/demo-littlefin-stream/us-central1';

function makeEmulatorToken(payload) {
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `e30.${encodedPayload}.emulator`;
}

async function invokeFunction(name, { appCheckToken, authToken, data = {} } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  return fetch(`${functionsBaseUrl}/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data }),
  });
}

test('stable callable export names are available', () => {
  for (const name of callableNames) {
    assert.equal(typeof functions[name], 'function', `${name} export`);
  }
});

emulatorTest('Functions Emulator enforces App Check and retains admin authorization', async (t) => {
  for (const name of callableNames) {
    let missingAppCheck;
    try {
      missingAppCheck = await invokeFunction(name);
    } catch (error) {
      if (error.cause && error.cause.code === 'ECONNREFUSED') {
        t.skip('Functions Emulator is not running.');
        return;
      }
      throw error;
    }
    assert.equal(missingAppCheck.status, 401, `${name} rejects missing App Check`);
    assert.equal(
      (await missingAppCheck.json()).error.status,
      'UNAUTHENTICATED',
      `${name} reports a missing App Check token`,
    );
  }

  const appCheckToken = makeEmulatorToken({ sub: 'synthetic-app-check-id' });
  const catalogResponse = await invokeFunction('getStoreCatalog', { appCheckToken });
  assert.equal(catalogResponse.status, 200);
  const catalog = await catalogResponse.json();
  assert.equal(catalog.result.products.length, 34);

  const normalUserResponse = await invokeFunction('adminDashboard', {
    appCheckToken,
    authToken: makeEmulatorToken({ sub: 'synthetic-normal-user' }),
  });
  assert.equal(normalUserResponse.status, 403);
  assert.equal((await normalUserResponse.json()).error.status, 'PERMISSION_DENIED');

  const adminResponse = await invokeFunction('adminDashboard', {
    appCheckToken,
    authToken: makeEmulatorToken({ sub: 'synthetic-admin', admin: true }),
  });
  assert.equal(adminResponse.status, 200);
  const dashboard = await adminResponse.json();
  assert.ok(Array.isArray(dashboard.result.recentOrders));
});

test('public callable methods reject non-POST requests', async () => {
  await assert.rejects(
    service.createOrder({ rawRequest: { method: 'GET' }, data: {} }),
    (error) => error.code === 'invalid-argument',
  );
  await assert.rejects(
    service.getOrderStatus({ rawRequest: { method: 'GET' }, data: {} }),
    (error) => error.code === 'invalid-argument',
  );
  await assert.rejects(
    service.getOrderStatus({
      rawRequest: { method: 'POST' },
      data: { trackingToken: 'A'.repeat(43) },
    }),
    (error) => error.code === 'invalid-argument',
  );
});

test('admin functions require the explicit admin claim', async () => {
  await assert.rejects(
    service.adminDashboard({
      rawRequest: { method: 'POST' },
      auth: { uid: 'synthetic-user', token: { admin: 'true' } },
      data: {},
    }),
    (error) => error.code === 'permission-denied',
  );
});
