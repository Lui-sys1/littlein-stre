import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc
} from "firebase/firestore";

const PROJECT_ID = "demo-littlefin-stream";
const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
let testEnvironment;

before(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules }
  });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
  await testEnvironment.withSecurityRulesDisabled(async context => {
    const database = context.firestore();
    await Promise.all([
      setDoc(doc(database, "orders", "order-1"), {
        folio: "LF-TEST-1",
        customerId: "customer-1",
        status: "PENDIENTE"
      }),
      setDoc(doc(database, "customers", "customer-1"), {
        authUid: "customer-user",
        displayName: "Cliente de prueba"
      }),
      setDoc(doc(database, "admins", "admin-user"), {
        role: "admin",
        active: true
      }),
      setDoc(doc(database, "admins", "regular-user"), {
        role: "user",
        active: false
      }),
      setDoc(doc(database, "settings", "checkout"), {
        allowedMethods: ["Transferencia", "Link de pago", "Efectivo"]
      })
    ]);
  });
});

after(async () => {
  await testEnvironment?.cleanup();
});

test("usuario anónimo no puede leer pedidos", async () => {
  const database = testEnvironment.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(database, "orders", "order-1")));
  await assertFails(getDocs(collection(database, "orders")));
});

test("usuario autenticado normal no puede consultar pedidos", async () => {
  const database = testEnvironment.authenticatedContext("regular-user").firestore();
  await assertFails(getDoc(doc(database, "orders", "order-1")));
  await assertFails(getDocs(collection(database, "orders")));
});

test("usuario normal no puede modificar ni asignarse un rol administrativo", async () => {
  const database = testEnvironment.authenticatedContext("regular-user").firestore();
  await assertFails(updateDoc(doc(database, "admins", "regular-user"), {
    role: "admin",
    active: true
  }));
  await assertFails(setDoc(doc(database, "admins", "regular-user"), {
    role: "admin",
    active: true
  }));
});

test("usuario normal no puede leer ni modificar configuración comercial", async () => {
  const database = testEnvironment.authenticatedContext("regular-user").firestore();
  await assertFails(getDoc(doc(database, "settings", "checkout")));
  await assertFails(updateDoc(doc(database, "settings", "checkout"), {
    allowedMethods: ["arbitrary"]
  }));
});

test("custom claim administrativo permite leer los datos administrativos permitidos", async () => {
  const database = testEnvironment.authenticatedContext("admin-user", {
    admin: true
  }).firestore();

  await assertSucceeds(getDoc(doc(database, "orders", "order-1")));
  await assertSucceeds(getDocs(collection(database, "orders")));
  await assertSucceeds(getDoc(doc(database, "settings", "checkout")));
  await assertSucceeds(getDoc(doc(database, "admins", "admin-user")));
});

test("las reglas rechazan escrituras directas de pedidos, incluso desde un admin", async () => {
  const userDatabase = testEnvironment.authenticatedContext("regular-user").firestore();
  const adminDatabase = testEnvironment.authenticatedContext("admin-user", {
    admin: true
  }).firestore();

  await assertFails(setDoc(doc(userDatabase, "orders", "browser-order"), {
    status: "PENDIENTE"
  }));
  await assertFails(updateDoc(doc(adminDatabase, "orders", "order-1"), {
    status: "ENTREGADO"
  }));
  await assertFails(deleteDoc(doc(adminDatabase, "orders", "order-1")));
});

test("datos de clientes solo son visibles para el propio usuario y admins", async () => {
  const ownerDatabase = testEnvironment.authenticatedContext("customer-user").firestore();
  const otherDatabase = testEnvironment.authenticatedContext("other-user").firestore();
  const anonymousDatabase = testEnvironment.unauthenticatedContext().firestore();
  const adminDatabase = testEnvironment.authenticatedContext("admin-user", {
    admin: true
  }).firestore();

  await assertSucceeds(getDoc(doc(ownerDatabase, "customers", "customer-1")));
  await assertFails(getDoc(doc(otherDatabase, "customers", "customer-1")));
  await assertFails(getDoc(doc(anonymousDatabase, "customers", "customer-1")));
  await assertFails(getDocs(collection(ownerDatabase, "customers")));
  await assertSucceeds(getDocs(collection(adminDatabase, "customers")));
  await assertFails(updateDoc(doc(ownerDatabase, "customers", "customer-1"), {
    authUid: "other-user"
  }));
});

test("los admins no pueden escribir roles ni configuración desde el cliente", async () => {
  const database = testEnvironment.authenticatedContext("admin-user", {
    admin: true
  }).firestore();

  await assertFails(setDoc(doc(database, "admins", "new-admin"), {
    role: "admin",
    active: true
  }));
  await assertFails(updateDoc(doc(database, "settings", "checkout"), {
    allowedMethods: ["arbitrary"]
  }));
});

test("auditoría, inventario, catálogo y límites de llamadas no son accesibles desde clientes", async () => {
  const anonymous = testEnvironment.unauthenticatedContext().firestore();
  const admin = testEnvironment.authenticatedContext("admin-user", {
    admin: true
  }).firestore();

  for (const collectionName of ["audit", "inventory", "products", "rateLimits", "idempotency", "metadata"]) {
    await assertFails(getDocs(collection(anonymous, collectionName)));
    await assertFails(getDocs(collection(admin, collectionName)));
    await assertFails(setDoc(doc(anonymous, collectionName, "client-write"), {
      value: "not allowed"
    }));
    await assertFails(setDoc(doc(admin, collectionName, "client-write"), {
      value: "not allowed"
    }));
  }
});
