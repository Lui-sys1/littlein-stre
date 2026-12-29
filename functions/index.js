'use strict';

const { onCall } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const service = require('./service');

const trackingSecret = defineSecret('TRACKING_TOKEN_SECRET');
const callableOptions = {
  region: 'us-central1',
  enforceAppCheck: true,
  serviceAccount: 'littlefin-functions-runtime@littlefin-stream-cfe30.iam.gserviceaccount.com',
};

exports.createOrder = onCall(
  { ...callableOptions, secrets: [trackingSecret] },
  (request) => service.createOrder(request, trackingSecret.value()),
);
exports.getOrderStatus = onCall(callableOptions, service.getOrderStatus);
exports.getStoreCatalog = onCall(callableOptions, service.getStoreCatalog);
exports.adminDashboard = onCall(callableOptions, service.adminDashboard);
exports.adminListOrders = onCall(callableOptions, service.adminListOrders);
exports.adminUpdateOrder = onCall(callableOptions, service.adminUpdateOrder);
exports.adminListCustomers = onCall(callableOptions, service.adminListCustomers);
exports.adminGetCustomer = onCall(callableOptions, service.adminGetCustomer);
exports.adminListProducts = onCall(callableOptions, service.adminListProducts);
exports.adminSetProduct = onCall(callableOptions, service.adminSetProduct);
exports.adminGetSettings = onCall(callableOptions, service.adminGetSettings);
exports.adminSetSettings = onCall(callableOptions, service.adminSetSettings);
exports.adminListInventory = onCall(callableOptions, service.adminListInventory);
exports.adminAddInventory = onCall(callableOptions, service.adminAddInventory);
exports.adminAssignInventory = onCall(callableOptions, service.adminAssignInventory);
