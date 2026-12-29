import {
  getIdTokenResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from "firebase/auth";
import { getFirebaseClient, isFirebaseConfigured } from "./firebase-client.js";

const loginPanel = document.getElementById("admin-login");
const dashboard = document.getElementById("admin-dashboard");
const statusMessage = document.getElementById("admin-status");
const loginForm = document.getElementById("admin-login-form");
const logoutButton = document.getElementById("admin-logout");
const resetButton = document.getElementById("admin-reset-password");
const verificationButton = document.getElementById("admin-send-verification");
const paymentStates = ["PENDIENTE", "PAGADO", "FALLIDO", "REEMBOLSADO"];

let client = null;
let orders = [];
let productsCache = [];
let nextCursor = null;
let selectedOrder = null;
let activeView = "orders";

function showStatus(message) {
  statusMessage.textContent = message;
}

function setFormDisabled(disabled) {
  loginForm.querySelectorAll("input, button").forEach(control => {
    control.disabled = disabled;
  });
  resetButton.disabled = disabled;
}

function showSignedOut() {
  loginPanel.hidden = false;
  dashboard.hidden = true;
  logoutButton.hidden = true;
  document.getElementById("delivery-secret").textContent = "";
  document.getElementById("delivery-secret").hidden = true;
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = String(value);
}

function formatPesosMinor(value) {
  if (!Number.isSafeInteger(value) || value < 0) return "No disponible";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN"
  }).format(value / 100);
}

function formatDate(value) {
  if (!Number.isFinite(value)) return "No disponible";
  return new Date(value).toLocaleString("es-MX");
}

function safeErrorMessage(error, fallback) {
  const message = error && typeof error.message === "string"
    ? error.message.trim()
    : "";
  return message && message.length <= 180 ? message : fallback;
}

async function call(name, data = {}) {
  if (!client) throw new Error("La sesión administrativa no está disponible.");
  return client.call(name, data);
}

function appendCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value === null || value === undefined ? "—" : String(value);
  row.appendChild(cell);
  return cell;
}

function makeButton(label, action, disabled = false) {
  const button = document.createElement("button");
  button.className = "button button-secondary";
  button.type = "button";
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener("click", action);
  return button;
}

function makeSelect(values, selected) {
  const select = document.createElement("select");
  values.forEach(value => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
  if (!values.includes(selected)) {
    const current = document.createElement("option");
    current.value = selected;
    current.textContent = selected;
    select.appendChild(current);
  }
  select.value = selected;
  return select;
}

function showView(view) {
  activeView = view;
  document.querySelectorAll(".admin-view").forEach(section => {
    section.hidden = section.id !== `view-${view}`;
  });
  document.querySelectorAll("[data-admin-view]").forEach(button => {
    const active = button.dataset.adminView === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
  loadView(view).catch(error => {
    showStatus(`No se pudo cargar ${view}: ${safeErrorMessage(error, "verifica la conexión e inténtalo de nuevo.")}`);
  });
}

async function loadDashboard() {
  const result = await call("adminDashboard");
  setText("metric-orders", result.totalOrders);
  setText("metric-pending", result.orderCounts?.PENDIENTE ?? 0);
  setText("metric-paid", result.paidOrders);
  setText("metric-delivered", result.deliveredOrders);
  setText("metric-sales", formatPesosMinor(result.salesMinor));
}

async function loadOrders({ append = false } = {}) {
  const status = document.getElementById("orders-filter").value;
  const search = document.getElementById("orders-query").value.trim();
  const request = { limit: 50 };
  if (search) request.search = search;
  else if (status) request.status = status;
  if (append && nextCursor) request.after = nextCursor;

  const result = await call("adminListOrders", request);
  orders = append ? [...orders, ...result.orders] : result.orders;
  nextCursor = result.nextCursor;
  document.getElementById("orders-more").hidden = !nextCursor;
  renderOrders();
}

function renderOrders() {
  const body = document.getElementById("orders-body");
  body.replaceChildren();

  orders.forEach(order => {
    const row = document.createElement("tr");
    appendCell(row, order.folio);
    appendCell(row, order.customer?.name || "—");
    appendCell(row, formatDate(order.createdAt));
    appendCell(row, formatPesosMinor(order.totalMinor));
    appendCell(row, order.status);

    const paymentCell = document.createElement("td");
    const paymentSelect = makeSelect(paymentStates, order.paymentStatus);
    paymentCell.appendChild(paymentSelect);
    row.appendChild(paymentCell);

    const actions = document.createElement("td");
    actions.className = "admin-actions";
    actions.appendChild(makeButton("Ver detalle", () => showOrderDetails(order)));
    actions.appendChild(makeButton("Guardar pago", async () => {
      if (paymentSelect.value === order.paymentStatus) {
        showStatus("Selecciona un cambio de estado de pago.");
        return;
      }
      try {
        await call("adminUpdateOrder", {
          orderId: order.orderId,
          updates: { paymentStatus: paymentSelect.value }
        });
        showStatus(`Estado de pago actualizado para ${order.folio}.`);
        await refreshPanel();
      } catch (error) {
        showStatus(`No se pudo actualizar el pago: ${safeErrorMessage(error, "verifica el estado e inténtalo de nuevo.")}`);
      }
    }));

    const canCancel =
      !["CANCELADO", "ENTREGADO", "EN_PROCESO"].includes(order.status) &&
      !["CANCELADO", "ENTREGADO", "EN_PROCESO"].includes(order.deliveryStatus);
    actions.appendChild(makeButton("Cancelar pedido", async () => {
      if (!window.confirm(`¿Cancelar el pedido ${order.folio}?`)) return;
      try {
        await call("adminUpdateOrder", {
          orderId: order.orderId,
          updates: { deliveryStatus: "CANCELADO" }
        });
        showStatus(`Pedido ${order.folio} cancelado.`);
        await refreshPanel();
      } catch (error) {
        showStatus(`No se pudo cancelar el pedido: ${safeErrorMessage(error, "verifica el estado e inténtalo de nuevo.")}`);
      }
    }, !canCancel));

    const canAssign = order.paymentStatus === "PAGADO"
      && !["ENTREGADO", "CANCELADO"].includes(order.deliveryStatus);
    actions.appendChild(makeButton("Asignar inventario", () => openDeliveryDialog(order), !canAssign));
    row.appendChild(actions);
    body.appendChild(row);
  });
}

function showOrderDetails(order) {
  const body = document.getElementById("order-detail-body");
  body.replaceChildren();
  const details = [
    ["Folio", order.folio],
    ["Cliente", order.customer?.name],
    ["Contacto", order.customer?.contact],
    ["Método de pago", order.paymentMethod],
    ["Estado del pedido", order.status],
    ["Estado del pago", order.paymentStatus],
    ["Estado de entrega", order.deliveryStatus],
    ["Subtotal", formatPesosMinor(order.subtotalMinor)],
    ["Descuento", formatPesosMinor(order.discountMinor)],
    ["Total", formatPesosMinor(order.totalMinor)]
  ];

  details.forEach(([label, value]) => {
    const paragraph = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    paragraph.append(strong, document.createTextNode(value ?? "—"));
    body.appendChild(paragraph);
  });

  const products = document.createElement("ul");
  (Array.isArray(order.items) ? order.items : []).forEach(item => {
    const line = document.createElement("li");
    line.textContent =
      `${item.name} — Cantidad: ${item.quantity} — ${formatPesosMinor(item.unitPrice * item.quantity * 100)}`;
    products.appendChild(line);
  });
  body.appendChild(products);
  document.getElementById("order-dialog").showModal();
}

async function loadCustomers(search = "") {
  const request = { limit: 100 };
  if (search) request.search = search;
  const result = await call("adminListCustomers", request);
  const body = document.getElementById("customers-body");
  body.replaceChildren();

  result.customers.forEach(customer => {
    const row = document.createElement("tr");
    appendCell(row, customer.name);
    appendCell(row, customer.contact);
    appendCell(row, customer.orderCount);
    appendCell(row, formatDate(customer.lastOrderAt));
    body.appendChild(row);
  });
}

async function loadProducts() {
  const result = await call("adminListProducts");
  const body = document.getElementById("products-body");
  const select = document.getElementById("product-name");
  productsCache = result.products;
  body.replaceChildren();
  select.replaceChildren();

  result.products.forEach(product => {
    const option = document.createElement("option");
    option.value = product.name;
    option.textContent = product.name;
    select.appendChild(option);

    const row = document.createElement("tr");
    appendCell(row, product.name);
    appendCell(row, formatPesosMinor(product.price * 100));
    appendCell(row, product.active ? "Disponible" : "No disponible");
    const action = document.createElement("td");
    action.appendChild(makeButton("Editar", () => {
      select.value = product.name;
      document.getElementById("product-price").value = product.price;
      document.getElementById("product-active").checked = product.active;
    }));
    row.appendChild(action);
    body.appendChild(row);
  });

  const firstProduct = result.products[0];
  if (firstProduct) {
    document.getElementById("product-price").value = firstProduct.price;
    document.getElementById("product-active").checked = firstProduct.active;
  }
}

async function loadInventory() {
  const result = await call("adminListInventory", { limit: 100 });
  const body = document.getElementById("inventory-body");
  body.replaceChildren();
  result.inventory.forEach(item => {
    const row = document.createElement("tr");
    appendCell(row, item.productName);
    appendCell(row, item.status);
    appendCell(row, formatDate(item.createdAt));
    body.appendChild(row);
  });
}

async function loadSettings() {
  const result = await call("adminGetSettings");
  document.getElementById("settings-store-name").value = result.settings.storeName;
  document.getElementById("settings-support").value = result.settings.supportContact;
  document.getElementById("settings-notice").value = result.settings.notice;
  document.getElementById("settings-orders-enabled").checked = result.settings.ordersEnabled;
}

async function loadView(view) {
  if (view === "orders") {
    await loadOrders();
  } else if (view === "customers") {
    await loadCustomers();
  } else if (view === "products") {
    await loadProducts();
  } else if (view === "inventory") {
    await loadInventory();
  } else if (view === "settings") {
    await loadSettings();
  }
}

async function refreshPanel() {
  showStatus("Actualizando información administrativa...");
  await loadDashboard();
  await loadView(activeView);
  showStatus("Información actualizada.");
}

async function openDeliveryDialog(order) {
  selectedOrder = order;
  document.getElementById("delivery-order-label").textContent =
    `Pedido ${order.folio} — ${order.customer?.name || "Cliente"}`;
  const select = document.getElementById("delivery-inventory");
  const result = document.getElementById("delivery-result");
  const secret = document.getElementById("delivery-secret");
  select.replaceChildren();
  result.hidden = true;
  secret.hidden = true;
  secret.textContent = "";

  try {
    const response = await call("adminListInventory", { status: "available", limit: 100 });
    const names = new Set((order.items || []).map(item => item.name));
    const matching = response.inventory.filter(item => names.has(item.productName));
    matching.forEach(item => {
      const option = document.createElement("option");
      option.value = item.inventoryId;
      option.textContent = `${item.productName} — ${item.inventoryId}`;
      select.appendChild(option);
    });
    if (matching.length === 0) {
      result.textContent = "No hay credenciales compatibles disponibles para este pedido.";
      result.hidden = false;
      document.getElementById("delivery-form").querySelector("button[type=submit]").disabled = true;
    } else {
      document.getElementById("delivery-form").querySelector("button[type=submit]").disabled = false;
    }
    document.getElementById("delivery-dialog").showModal();
  } catch (error) {
    showStatus(`No se pudo consultar el inventario: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  }
}

function showAdminPanel() {
  loginPanel.hidden = true;
  dashboard.hidden = false;
  logoutButton.hidden = false;
  showStatus("");
  refreshPanel().catch(error => {
    showStatus(`No se pudo cargar el panel: ${safeErrorMessage(error, "revisa la conexión e inténtalo de nuevo.")}`);
  });
}

document.querySelectorAll("[data-admin-view]").forEach(button => {
  button.addEventListener("click", () => showView(button.dataset.adminView));
});

document.getElementById("admin-refresh").addEventListener("click", () => {
  refreshPanel().catch(error => {
    showStatus(`No se pudo actualizar: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  });
});

document.getElementById("orders-search").addEventListener("click", () => {
  loadOrders().catch(error => {
    showStatus(`No se pudieron buscar pedidos: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  });
});

document.getElementById("orders-more").addEventListener("click", () => {
  loadOrders({ append: true }).catch(error => {
    showStatus(`No se pudieron cargar más pedidos: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  });
});

document.getElementById("customers-search").addEventListener("click", () => {
  loadCustomers(document.getElementById("customers-query").value.trim()).catch(error => {
    showStatus(`No se pudo buscar el cliente: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  });
});

document.getElementById("product-form").addEventListener("submit", async event => {
  event.preventDefault();
  const name = document.getElementById("product-name").value;
  const price = Number(document.getElementById("product-price").value);
  const active = document.getElementById("product-active").checked;
  if (!name || !Number.isSafeInteger(price) || price < 1) {
    showStatus("Ingresa un producto y un precio válido.");
    return;
  }
  try {
    await call("adminSetProduct", { name, price, active });
    showStatus("Producto actualizado. La tienda consultará el nuevo precio al cargar el catálogo.");
    await loadProducts();
  } catch (error) {
    showStatus(`No se pudo guardar el producto: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  }
});

document.getElementById("product-name").addEventListener("change", event => {
  const product = productsCache.find(item => item.name === event.target.value);
  if (!product) return;
  document.getElementById("product-price").value = product.price;
  document.getElementById("product-active").checked = product.active;
});

document.getElementById("inventory-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const productName = String(formData.get("productName") || "").trim();
  const secret = String(formData.get("secret") || "");
  if (!productName || !secret) {
    showStatus("Completa el producto y la credencial.");
    return;
  }
  try {
    await call("adminAddInventory", { productName, secret });
    form.reset();
    showStatus("Credencial agregada al inventario. No se mostró ni registró su valor.");
    await loadInventory();
  } catch (error) {
    showStatus(`No se pudo agregar al inventario: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  }
});

document.getElementById("settings-form").addEventListener("submit", async event => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const settings = {
    storeName: String(formData.get("storeName") || "").trim(),
    supportContact: String(formData.get("supportContact") || "").trim(),
    notice: String(formData.get("notice") || "").trim(),
    ordersEnabled: document.getElementById("settings-orders-enabled").checked
  };
  try {
    await call("adminSetSettings", { settings });
    showStatus("Configuración comercial guardada.");
  } catch (error) {
    showStatus(`No se pudo guardar la configuración: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
  }
});

document.getElementById("delivery-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!selectedOrder) return;
  const inventoryId = document.getElementById("delivery-inventory").value;
  if (!inventoryId) {
    showStatus("Selecciona una credencial disponible.");
    return;
  }
  const submitButton = event.currentTarget.querySelector("button[type=submit]");
  submitButton.disabled = true;
  try {
    const result = await call("adminAssignInventory", {
      orderId: selectedOrder.orderId,
      inventoryId
    });
    const secret = document.getElementById("delivery-secret");
    secret.textContent = result.deliverySecret;
    secret.hidden = false;
    const message = document.getElementById("delivery-result");
    message.textContent =
      `Asignación registrada para ${result.folio}. Entrega: ${result.deliveryStatus}. La credencial no se envió al cliente.`;
    message.hidden = false;
    showStatus("Inventario asignado. La entrega requiere compartir la información manualmente.");
    await loadDashboard();
    await loadOrders();
    await loadInventory();
  } catch (error) {
    showStatus(`No se pudo asignar el inventario: ${safeErrorMessage(error, "inténtalo de nuevo.")}`);
    submitButton.disabled = false;
  }
});

document.getElementById("order-dialog-close").addEventListener("click", () => {
  document.getElementById("order-dialog").close();
});
document.getElementById("delivery-dialog-close").addEventListener("click", () => {
  document.getElementById("delivery-dialog").close();
  selectedOrder = null;
  document.getElementById("delivery-secret").textContent = "";
  document.getElementById("delivery-secret").hidden = true;
});

if (!isFirebaseConfigured()) {
  showSignedOut();
  setFormDisabled(true);
  resetButton.disabled = true;
  showStatus("Falta configurar la aplicación web de Firebase en las variables VITE_FIREBASE_*.");
} else {
  getFirebaseClient()
    .then(firebaseClient => {
      client = firebaseClient;
      onAuthStateChanged(client.auth, async user => {
        verificationButton.hidden = true;
        if (!user) {
          showSignedOut();
          return;
        }

        if (!user.emailVerified) {
          showSignedOut();
          verificationButton.hidden = false;
          showStatus("Verifica el correo de esta cuenta antes de continuar.");
          return;
        }

        try {
          const token = await getIdTokenResult(user, true);
          if (token.claims.admin !== true) {
            await signOut(client.auth);
            showStatus("Esta cuenta no tiene autorización administrativa.");
            return;
          }

          showAdminPanel();
        } catch {
          await signOut(client.auth);
          showSignedOut();
          showStatus("No se pudo validar la autorización. Vuelve a iniciar sesión.");
        }
      });

      loginForm.addEventListener("submit", async event => {
        event.preventDefault();
        const formData = new FormData(loginForm);
        const email = String(formData.get("email") || "").trim();
        const password = String(formData.get("password") || "");
        setFormDisabled(true);
        showStatus("Validando acceso...");

        try {
          await signInWithEmailAndPassword(client.auth, email, password);
        } catch {
          showStatus("No se pudo iniciar sesión. Revisa los datos e inténtalo de nuevo.");
        } finally {
          setFormDisabled(false);
        }
      });

      resetButton.addEventListener("click", async () => {
        const email = document.getElementById("admin-email").value.trim();
        if (!email) {
          showStatus("Escribe tu correo para solicitar la recuperación.");
          return;
        }
        try {
          await sendPasswordResetEmail(client.auth, email);
          showStatus("Si la cuenta puede recuperar acceso, recibirás instrucciones por correo.");
        } catch {
          showStatus("No se pudo iniciar la recuperación. Verifica la configuración de Authentication.");
        }
      });

      verificationButton.addEventListener("click", async () => {
        const user = client.auth.currentUser;
        if (!user) {
          showStatus("Inicia sesión antes de solicitar la verificación.");
          return;
        }
        try {
          await sendEmailVerification(user);
          await signOut(client.auth);
          showStatus("Se envió el correo de verificación. Confirma la dirección y vuelve a iniciar sesión.");
        } catch {
          showStatus("No se pudo enviar el correo de verificación.");
        }
      });

      logoutButton.addEventListener("click", async () => {
        try {
          await signOut(client.auth);
          showStatus("Sesión cerrada.");
        } catch {
          showStatus("No se pudo cerrar la sesión. Inténtalo de nuevo.");
        }
      });
    })
    .catch(() => {
      showSignedOut();
      setFormDisabled(true);
      resetButton.disabled = true;
      showStatus("No se pudo inicializar Firebase. Revisa las variables de configuración.");
    });
}
