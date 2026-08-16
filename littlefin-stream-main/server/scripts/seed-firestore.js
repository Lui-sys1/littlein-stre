import "dotenv/config";
import { catalog, paymentMethods } from "../src/data/catalog.js";
import { getFirebase } from "../src/services/firebase.js";

if (catalog.length !== 34) throw new Error(`Migration stopped: expected 34 products, found ${catalog.length}.`);
const names = new Set(catalog.map((product) => product.cartName));
if (names.size !== 34) throw new Error("Migration stopped: duplicate cart identifiers found.");

const { db, admin } = getFirebase();
const batch = db.batch();
for (const { id, ...product } of catalog) {
  const ref = db.collection("products").doc(id);
  batch.set(ref, { ...product, createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
}
for (const { id, ...method } of paymentMethods) {
  batch.set(db.collection("paymentMethods").doc(id), { ...method, createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
}
await batch.commit();
console.log("Migration complete: 34 products and 3 payment methods written.");
