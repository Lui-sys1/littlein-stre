
function cargarCarritoSeguro() {
  try {
    if (localStorage.getItem("carritoVaciadoPedido")) return [];

    const guardado = JSON.parse(localStorage.getItem("carrito")) || [];

    if (!Array.isArray(guardado)) return [];

    return guardado
      .filter(item => item && typeof item.nombre === "string")
      .map(item => ({
        nombre: item.nombre.trim().slice(0, 120),
        precio: Number(item.precio),
        cantidad: Number.isInteger(item.cantidad) && item.cantidad > 0
          ? item.cantidad
          : 1
      }))
      .filter(item => item.nombre && Number.isFinite(item.precio) && item.precio >= 0);
  } catch (error) {
    console.warn("No se pudo leer el carrito guardado:", error);
    return [];
  }
}

let carrito = cargarCarritoSeguro();

/* ================= CONFIGURACIÓN ================= */

const CONFIG = {
  nombreTienda: "LITTLEFIN STREAM",
  whatsapp: "5212201467666",
  banco: "BBVA",
  clabe: "012180 01576131777 3",
  urlSeguimiento: "https://littlein-stre.onrender.com/gracias"
};

const CHECKOUT_REQUEST_STORAGE_KEY = "checkoutRequestPendiente";

function tieneCheckoutPendiente() {
  return localStorage.getItem(CHECKOUT_REQUEST_STORAGE_KEY) !== null;
}

function bloquearEdicionCarrito(bloqueado = tieneCheckoutPendiente()) {
  document.querySelectorAll(".opcion-pago").forEach(button => {
    button.disabled = bloqueado;
  });
  document.querySelectorAll(".btn-eliminar").forEach(button => {
    button.disabled = bloqueado;
  });

  const campoNombre = document.getElementById("nombre-cliente");
  if (campoNombre) campoNombre.readOnly = bloqueado;

  const botonVaciar = document.querySelector(".btn-vaciar");
  if (botonVaciar) botonVaciar.disabled = bloqueado || carrito.length === 0;
}

async function obtenerHuellaCheckout(datos) {
  if (!window.crypto?.subtle || !window.TextEncoder) {
    throw new Error("Este navegador no permite asegurar el reintento del pedido.");
  }

  const bytes = new TextEncoder().encode(JSON.stringify(datos));
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function nuevaClaveIdempotencia() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();

  if (window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  }

  throw new Error("Este navegador no permite generar una clave segura para el pedido.");
}

async function obtenerSolicitudCheckout(datos) {
  const huella = await obtenerHuellaCheckout(datos);
  const guardada = localStorage.getItem(CHECKOUT_REQUEST_STORAGE_KEY);

  if (guardada !== null) {
    let solicitud;
    try {
      solicitud = JSON.parse(guardada);
    } catch {
      throw new Error("La solicitud pendiente no se puede validar. Conserva el carrito y contacta a soporte.");
    }

    if (
      !solicitud ||
      typeof solicitud.requestId !== "string" ||
      typeof solicitud.fingerprint !== "string" ||
      solicitud.fingerprint !== huella
    ) {
      throw new Error("Hay una solicitud pendiente con otros datos. Restáuralos y vuelve a intentar para evitar duplicados.");
    }

    return solicitud;
  }

  const solicitud = {
    requestId: nuevaClaveIdempotencia(),
    fingerprint: huella
  };
  const serializada = JSON.stringify(solicitud);
  localStorage.setItem(CHECKOUT_REQUEST_STORAGE_KEY, serializada);

  if (localStorage.getItem(CHECKOUT_REQUEST_STORAGE_KEY) !== serializada) {
    localStorage.removeItem(CHECKOUT_REQUEST_STORAGE_KEY);
    throw new Error("No se pudo guardar la clave de protección contra pedidos duplicados.");
  }

  return solicitud;
}

/* ================= GUARDAR ================= */

function guardarCarrito() {
  localStorage.setItem("carrito", JSON.stringify(carrito));
}

function leerJSONLocalStorage(clave, valorPorDefecto) {
  const valor = localStorage.getItem(clave);
  if (valor === null) return valorPorDefecto;

  try {
    return JSON.parse(valor);
  } catch (error) {
    throw new Error(`No se pudo leer ${clave}: ${error.message}`);
  }
}

function capturarDatosPedidoStorage() {
  const claves = [
    "pedidosPendientes",
    "pedidoPendiente",
    "ultimoPedido",
    "carrito",
    "carritoVaciadoPedido"
  ];

  return claves.reduce((datos, clave) => {
    datos[clave] = localStorage.getItem(clave);
    return datos;
  }, {});
}

function restaurarDatosStorage(datos) {
  const errores = [];

  Object.entries(datos).forEach(([clave, valor]) => {
    try {
      if (valor === null) {
        localStorage.removeItem(clave);
      } else {
        localStorage.setItem(clave, valor);
      }

      if (localStorage.getItem(clave) !== valor) {
        throw new Error(`No se pudo verificar la restauración de ${clave}.`);
      }
    } catch (error) {
      errores.push(error);
    }
  });

  return errores;
}

function guardarPedidoVerificado(pedido) {
  const datosAnteriores = capturarDatosPedidoStorage();
  const historial = leerJSONLocalStorage("pedidosPendientes", []);

  if (!Array.isArray(historial)) {
    throw new Error("El historial de pedidos guardado no es una lista válida.");
  }

  const pendienteAnterior = leerJSONLocalStorage("pedidoPendiente", null);
  if (
    pendienteAnterior &&
    (typeof pendienteAnterior !== "object" || Array.isArray(pendienteAnterior))
  ) {
    throw new Error("El pedido pendiente guardado tiene un formato inválido.");
  }

  const pedidoSerializado = JSON.stringify(pedido);
  const registrosConFolio = [
    ...historial.filter(item => item?.folio === pedido.folio),
    ...(pendienteAnterior?.folio === pedido.folio ? [pendienteAnterior] : [])
  ];

  if (registrosConFolio.some(item => JSON.stringify(item) !== pedidoSerializado)) {
    throw new Error(`El folio ${pedido.folio} ya existe con datos diferentes.`);
  }

  if (registrosConFolio.length === 0 && datosAnteriores.ultimoPedido === pedido.folio) {
    throw new Error(`El folio ${pedido.folio} ya existe en el almacenamiento local.`);
  }

  const historialIncluyePedido = historial.some(item =>
    item?.folio === pedido.folio && JSON.stringify(item) === pedidoSerializado
  );
  const historialNuevo = historialIncluyePedido ? historial : [...historial, pedido];
  const historialSerializado = JSON.stringify(historialNuevo);

  try {
    localStorage.setItem("pedidosPendientes", historialSerializado);
    localStorage.setItem("pedidoPendiente", pedidoSerializado);
    localStorage.setItem("ultimoPedido", pedido.folio);

    const historialLeido = JSON.parse(localStorage.getItem("pedidosPendientes"));
    const pendienteLeido = JSON.parse(localStorage.getItem("pedidoPendiente"));
    const ultimoFolioLeido = localStorage.getItem("ultimoPedido");

    if (
      JSON.stringify(historialLeido) !== historialSerializado ||
      JSON.stringify(historialLeido[historialLeido.length - 1]) !== pedidoSerializado ||
      JSON.stringify(pendienteLeido) !== pedidoSerializado ||
      pendienteLeido.folio !== ultimoFolioLeido
    ) {
      throw new Error("La verificación del pedido guardado no coincidió.");
    }
  } catch (error) {
    const erroresRestauracion = restaurarDatosStorage(datosAnteriores);
    if (erroresRestauracion.length > 0) {
      console.error("No se pudo restaurar por completo el almacenamiento:", erroresRestauracion);
    }
    throw new Error(`No se pudo guardar y verificar el pedido: ${error.message}`);
  }

  return datosAnteriores;
}

function limpiarCarritoVerificado(folio) {
  localStorage.setItem("carrito", "[]");

  if (localStorage.getItem("carrito") !== "[]") {
    throw new Error("No se pudo verificar la limpieza del carrito.");
  }

  localStorage.setItem("carritoVaciadoPedido", folio);
  if (localStorage.getItem("carritoVaciadoPedido") !== folio) {
    throw new Error("No se pudo guardar la marca de carrito limpio.");
  }
}

/* ================= AGREGAR ================= */

function agregarCarrito(nombre, precio) {
  if (pagando || tieneCheckoutPendiente()) {
    mostrarToast("Hay un pedido pendiente de respuesta. Reintenta desde el carrito antes de agregar productos.");
    return;
  }

  const nombreSeguro = typeof nombre === "string" ? nombre.trim().slice(0, 120) : "";
  const catalogo = window.littlefinCatalog;
  if (
    window.littlefinCatalogLoadError ||
    (window.littlefinFirebaseConfigured && !catalogo)
  ) {
    mostrarToast("Espera a que se valide el catálogo actualizado.");
    return;
  }

  const productoCatalogo = catalogo instanceof Map ? catalogo.get(nombreSeguro) : null;
  if (productoCatalogo && !productoCatalogo.active) {
    mostrarToast("Este producto no está disponible temporalmente.");
    return;
  }
  if (catalogo instanceof Map && !productoCatalogo) {
    mostrarToast("Este producto no se encuentra en el catálogo vigente.");
    return;
  }

  const precioSeguro = productoCatalogo
    ? productoCatalogo.price
    : Number(precio);

  if (!nombreSeguro || !Number.isFinite(precioSeguro) || precioSeguro < 0) {
    mostrarToast("No se pudo agregar el producto");
    return;
  }

  const carritoAnterior = carrito.map(item => ({ ...item }));
  carrito.push({
    nombre: nombreSeguro,
    precio: precioSeguro,
    cantidad: 1,
    disponible: true
  });

  try {
    localStorage.removeItem("carritoVaciadoPedido");
    guardarCarrito();
  } catch (error) {
    carrito = carritoAnterior;
    console.error("No se pudo guardar el producto en el carrito:", error);
    mostrarToast("No se pudo guardar el producto");
    return;
  }

  actualizarContador();
  mostrarToast("Producto agregado 🛒");
}

function actualizarPreciosCarrito(catalogo) {
  if (!(catalogo instanceof Map)) {
    throw new Error("El catálogo del servidor no es válido.");
  }

  const carritoAnterior = carrito.map(item => ({ ...item }));
  carrito = carrito.map(item => {
    const producto = catalogo.get(item.nombre);
    return producto
      ? { ...item, precio: producto.price, disponible: producto.active }
      : { ...item, disponible: false };
  });

  try {
    guardarCarrito();
  } catch (error) {
    carrito = carritoAnterior;
    console.error("No se pudieron actualizar los precios del carrito:", error?.message || "unknown");
    mostrarToast("No se pudieron actualizar los precios del carrito.");
    return;
  }

  mostrarCarrito();
  actualizarContador();
}

window.actualizarPreciosCarrito = actualizarPreciosCarrito;

/* ================= CONTADOR ================= */

function actualizarContador() {
  const contador =
    document.getElementById("contador") ||
    document.getElementById("cart-count");

  if (!contador) return;

  const cantidadElementos = carrito.reduce((total, item) =>
    total + (Number.isInteger(item.cantidad) && item.cantidad > 0 ? item.cantidad : 1),
  0);

  contador.textContent = String(cantidadElementos);

  if (!document.getElementById("estilos-pulse")) {
    const style = document.createElement("style");
    style.id = "estilos-pulse";

    style.textContent = `
      @keyframes pulse {
        0% { transform: scale(1); }
        50% { transform: scale(1.3); }
        100% { transform: scale(1); }
      }
    `;

    document.head.appendChild(style);
  }

  contador.style.animation = "none";
  void contador.offsetWidth;
  contador.style.animation = "pulse 0.6s ease-out";
}

/* ================= MÉTODOS DE PAGO ================= */

function actualizarMetodoPago(metodo) {
  const botones = {
    "Transferencia": "btn-transferencia",
    "Link de pago": "btn-link",
    "Efectivo": "btn-efectivo"
  };

  Object.values(botones).forEach(id => {
    document.getElementById(id)?.classList.remove("activo");
  });

  if (botones[metodo]) {
    document
      .getElementById(botones[metodo])
      ?.classList.add("activo");
  }

  const texto = document.getElementById("metodo-seleccionado");

  if (texto) {
    texto.textContent = metodo
      ? `Método seleccionado: ${metodo}`
      : "Ningún método seleccionado";
  }
}

function seleccionarPago(metodo) {
  if (pagando || tieneCheckoutPendiente()) {
    mostrarToast("Completa o reintenta el pedido pendiente antes de cambiar el método de pago.");
    return;
  }

  const permitidos = [
    "Transferencia",
    "Link de pago",
    "Efectivo"
  ];

  if (!permitidos.includes(metodo)) return;

  localStorage.setItem("metodoPago", metodo);
  actualizarMetodoPago(metodo);
}

function restaurarMetodoPago() {
  const metodo = localStorage.getItem("metodoPago");
  actualizarMetodoPago(metodo);
}

/* ================= MOSTRAR CARRITO ================= */

function mostrarCarrito() {
  const lista = document.getElementById("lista-carrito");
  const subtotalTexto = document.getElementById("subtotal");
  const descuentoTexto = document.getElementById("descuento");
  const totalTexto = document.getElementById("total");
  const vacio = document.getElementById("carrito-vacio");
  const btnPagar = document.getElementById("btn-pagar");
  const btnVaciar = document.querySelector(".btn-vaciar");

  if (!lista) return;

  lista.innerHTML = "";

  let subtotal = 0;

  carrito.forEach((item, index) => {
    const precio = Number(item.precio);
    const cantidad = Number.isInteger(item.cantidad) && item.cantidad > 0
      ? item.cantidad
      : 1;

    if (!Number.isFinite(precio) || precio < 0) return;

    subtotal += precio * cantidad;

    const div = document.createElement("div");
    div.classList.add("item-carrito");

    div.innerHTML = `
      <div class="item-left">
        <div class="item-logo">🎬</div>

        <div class="item-info">
          <span class="item-categoria">
            Streaming Premium
          </span>

          <h4 class="nombre-producto"></h4>

          <strong>
            ${formatearMoneda(precio * cantidad)}
          </strong>
        </div>
      </div>

      <button
        onclick="eliminarProducto(${index})"
        class="btn-eliminar"
        aria-label="Eliminar producto"
      >
        🗑️
      </button>
    `;

    div.querySelector(".nombre-producto").textContent =
      item.nombre;

    if (item.disponible === false) {
      const aviso = document.createElement("small");
      aviso.className = "producto-no-disponible";
      aviso.textContent = "Temporalmente no disponible. Elimínalo para continuar.";
      div.querySelector(".item-info").appendChild(aviso);
    }

    lista.appendChild(div);
  });

  const cantidadElementos = carrito.reduce((total, item) =>
    total + (Number.isInteger(item.cantidad) && item.cantidad > 0 ? item.cantidad : 1),
  0);

  const descuento = cantidadElementos >= 6
    ? 0.10
    : cantidadElementos >= 3
      ? 0.05
      : 0;

  const descuentoMonto = subtotal * descuento;
  const totalFinal = subtotal - descuentoMonto;
  const contieneProductosNoDisponibles = carrito.some(item => item.disponible === false);
  const catalogoNoDisponible = window.littlefinFirebaseConfigured &&
    (!window.littlefinCatalog || window.littlefinCatalogLoadError);

  if (subtotalTexto) {
    subtotalTexto.textContent = formatearMoneda(subtotal);
  }

  if (descuentoTexto) {
    descuentoTexto.textContent =
      `-${formatearMoneda(descuentoMonto)}`;
  }

  if (totalTexto) {
    totalTexto.textContent = formatearMoneda(totalFinal);
  }

  const cantidad = document.getElementById("cantidad-productos");

  if (cantidad) {
    cantidad.textContent = `${cantidadElementos} ${cantidadElementos === 1 ? "producto" : "productos"}`;
  }

  if (vacio) vacio.hidden = true;

  if (cantidadElementos === 0) {
    if (vacio) vacio.hidden = false;
    if (btnPagar) {
      btnPagar.disabled = true;
      btnPagar.textContent = "Tu carrito está vacío";
    }
    if (btnVaciar) btnVaciar.disabled = true;
  } else {
    if (btnPagar) {
      btnPagar.disabled = pagando || contieneProductosNoDisponibles || catalogoNoDisponible;
      btnPagar.textContent = contieneProductosNoDisponibles
        ? "Retira los productos no disponibles"
        : catalogoNoDisponible
          ? "Catálogo no disponible"
        : tieneCheckoutPendiente()
          ? `Reintentar pedido pendiente • ${formatearMoneda(totalFinal)}`
          : `🔒 Finalizar compra • ${formatearMoneda(totalFinal)}`;
    }
    if (btnVaciar) btnVaciar.disabled = pagando || tieneCheckoutPendiente();
  }

  if (btnPagar) btnPagar.setAttribute("aria-busy", String(pagando));
  bloquearEdicionCarrito(pagando || tieneCheckoutPendiente());
}

/* ================= FORMATO DE MONEDA ================= */

function formatearMoneda(cantidad) {
  return Number(cantidad).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN"
  });
}

/* ================= ELIMINAR PRODUCTO ================= */

function eliminarProducto(index) {
  if (pagando || tieneCheckoutPendiente()) {
    mostrarToast("Reintenta el pedido pendiente antes de modificar el carrito.");
    return;
  }

  carrito.splice(index, 1);

  guardarCarrito();
  mostrarCarrito();
  actualizarContador();
}

/* ================= VACIAR CARRITO ================= */

function vaciarCarrito() {
  if (pagando || tieneCheckoutPendiente()) {
    mostrarToast("Reintenta el pedido pendiente antes de vaciar el carrito.");
    return;
  }

  const carritoAnterior = carrito.map(item => ({ ...item }));
  carrito = [];

  try {
    localStorage.removeItem("carritoVaciadoPedido");
    guardarCarrito();
  } catch (error) {
    carrito = carritoAnterior;
    console.error("No se pudo vaciar el carrito:", error);
    return;
  }

  mostrarCarrito();
  actualizarContador();
}

/* ================= GENERAR ID ================= */

function generarID() {
  for (let intento = 0; intento < 100; intento++) {
    const folio = `LF-${Date.now().toString(36).toUpperCase()}-${crearTokenFolio()}`;
    if (!foliosExistentes().includes(folio)) return folio;
  }

  throw new Error("No se pudo generar un folio único en el almacenamiento local.");
}

function crearTokenFolio() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
  }

  if (window.crypto?.getRandomValues) {
    const valores = new Uint8Array(8);
    window.crypto.getRandomValues(valores);
    return Array.from(valores, valor => valor.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }

  return Math.random().toString(36).slice(2, 14).toUpperCase().padEnd(12, "0");
}

function foliosExistentes() {
  const folios = [];

  const pendientes = leerJSONLocalStorage("pedidosPendientes", []);
  if (!Array.isArray(pendientes)) {
    throw new Error("El historial de pedidos guardado no es una lista válida.");
  }

  pendientes.forEach(pedido => {
    if (pedido?.folio) folios.push(pedido.folio);
  });

  const pedidoPendiente = leerJSONLocalStorage("pedidoPendiente", null);
  if (
    pedidoPendiente &&
    (typeof pedidoPendiente !== "object" || Array.isArray(pedidoPendiente))
  ) {
    throw new Error("El pedido pendiente guardado tiene un formato inválido.");
  }
  if (pedidoPendiente?.folio) folios.push(pedidoPendiente.folio);

  const ultimoPedido = localStorage.getItem("ultimoPedido");
  if (ultimoPedido) folios.push(ultimoPedido);

  return folios;
}

/* ================= FECHA ================= */

function obtenerFecha() {
  return new Date().toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

/* ================= CALCULAR COMPRA ================= */

function calcularCompra() {
  const subtotal = carrito.reduce((acumulado, item) => {
    const precio = Number(item.precio);
    const cantidad = Number.isInteger(item.cantidad) && item.cantidad > 0
      ? item.cantidad
      : 1;

    return acumulado + (Number.isFinite(precio) && precio >= 0 ? precio * cantidad : 0);
  }, 0);

  const cantidadProductos = carrito.reduce((total, item) =>
    total + (Number.isInteger(item.cantidad) && item.cantidad > 0 ? item.cantidad : 1),
  0);

  const descuento = cantidadProductos >= 6
    ? 0.10
    : cantidadProductos >= 3
      ? 0.05
      : 0;

  const descuentoMonto = subtotal * descuento;
  const totalFinal = subtotal - descuentoMonto;

  return {
    subtotal,
    descuentoMonto,
    totalFinal
  };
}

/* ================= GENERAR TICKET ================= */

function generarMensajePedido(datos) {
  const {
    idPedido,
    fecha,
    nombreCliente,
    metodoPago,
    subtotal,
    descuentoMonto,
    totalFinal,
    productos = [],
    estadoPedido = "PENDIENTE",
    estadoPago = "PENDIENTE",
    estadoEntrega = "PENDIENTE",
    urlSeguimiento
  } = datos;

  let mensaje = "╭━━━━━━━━━━━━━━━━━━━━━━╮\n";
  mensaje += "       LITTLEFIN STREAM\n";
  mensaje += "       TICKET DE PEDIDO\n";
  mensaje += "╰━━━━━━━━━━━━━━━━━━━━━━╯\n\n";
  mensaje += " *PEDIDO GENERADO*\n";
  mensaje += `  Folio: *${idPedido}*\n`;
  mensaje += `  Fecha: ${fecha}\n\n`;
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *DATOS DEL CLIENTE*\n";
  mensaje += `${nombreCliente}\n\n`;
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *DETALLE DE TU PEDIDO*\n\n";

  productos.forEach((item, index) => {
    const cantidad = Number.isInteger(item.cantidad) && item.cantidad > 0
      ? item.cantidad
      : 1;
    const precioUnitario = Number(item.precio);

    mensaje += `${index + 1}. *${item.nombre}*\n`;
    mensaje += `   Precio individual: ${formatearMoneda(precioUnitario)}\n`;
    mensaje += `   Cantidad: ${cantidad}\n`;
    mensaje += `   Precio: ${formatearMoneda(precioUnitario * cantidad)}\n\n`;
  });

  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *RESUMEN DE COMPRA*\n\n";
  mensaje += `Subtotal: ${formatearMoneda(subtotal)}\n`;
  mensaje += `Descuento: -${formatearMoneda(descuentoMonto)}\n`;
  mensaje += "──────────────────────\n";
  mensaje += ` *TOTAL A PAGAR: ${formatearMoneda(totalFinal)}*\n\n`;
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *MÉTODO DE PAGO*\n";
  mensaje += `${metodoPago}\n\n`;

  if (metodoPago === "Transferencia") {
    mensaje += " *DATOS PARA TRANSFERENCIA*\n";
    mensaje += `Banco: ${CONFIG.banco}\n`;
    mensaje += `CLABE: ${CONFIG.clabe}\n\n`;
    mensaje += "Envía tu comprobante por este medio.\n";
  }

  if (metodoPago === "Link de pago") {
    mensaje += "Te compartiremos el enlace de pago por este medio.\n";
  }

  if (metodoPago === "Efectivo") {
    mensaje += "Coordina por este medio la forma de entrega y pago.\n";
  }

  mensaje += "\n━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *ESTADO DEL PEDIDO*\n";
  mensaje += `Pedido: ${estadoPedido}\n`;
  mensaje += `Pago: ${estadoPago}\n`;
  mensaje += `Entrega: ${estadoEntrega}\n`;
  mensaje += "La preparación de este ticket no confirma el pago ni la entrega.\n\n";
  mensaje += "Completa el pago según el método elegido y espera la confirmación.\n\n";
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *SEGUIMIENTO DE TU PEDIDO*\n";
  mensaje += `${urlSeguimiento || CONFIG.urlSeguimiento}\n\n`;
  mensaje += "Gracias por elegir Littlefin Stream.\n";
  mensaje += "Tu entretenimiento comienza aquí.";

  return mensaje;
}

/* ================= OVERLAY ================= */

function mostrarOverlay() {
  document.getElementById("overlay-proceso")?.remove();

  const overlay = document.createElement("div");
  overlay.id = "overlay-proceso";

  overlay.innerHTML = `
    <div class="contenido-overlay">
      <div class="texto-overlay">
        Preparando tu pedido...
      </div>
      <div class="loader"></div>
    </div>
  `;

  if (!document.getElementById("estilos-overlay")) {
    const style = document.createElement("style");
    style.id = "estilos-overlay";

    style.textContent = `
      #overlay-proceso {
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.88);
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        z-index: 99999;
      }

      .contenido-overlay {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 20px;
      }

      .texto-overlay {
        font-size: 18px;
      }

      .loader {
        border: 5px solid #1f2937;
        border-top: 5px solid #22c55e;
        border-radius: 50%;
        width: 42px;
        height: 42px;
        animation: spin 1s linear infinite;
      }

      @keyframes spin {
        to { transform: rotate(360deg); }
      }
    `;

    document.head.appendChild(style);
  }

  document.body.appendChild(overlay);

  return overlay;
}

/* ================= PAGAR ================= */

let pagando = false;

function centavosValidos(valor, campo) {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0) {
    throw new Error(`El importe ${campo} no es válido.`);
  }

  const centavos = Math.round(valor * 100);
  if (!Number.isSafeInteger(centavos) || Math.abs(valor * 100 - centavos) > 0.000001) {
    throw new Error(`El importe ${campo} no tiene precisión válida.`);
  }

  return centavos;
}

function agregarCantidades(items) {
  const cantidades = new Map();
  items.forEach(item => {
    cantidades.set(item.name, (cantidades.get(item.name) || 0) + item.quantity);
  });
  return cantidades;
}

function validarPedidoRemoto(resultado, solicitud) {
  const orden = resultado?.order;
  const token = resultado?.trackingToken;

  if (
    !orden ||
    typeof orden !== "object" ||
    typeof orden.folio !== "string" ||
    !/^LF-[A-Z0-9-]{5,64}$/i.test(orden.folio) ||
    typeof orden.customerName !== "string" ||
    typeof orden.paymentMethod !== "string" ||
    !Array.isArray(orden.items) ||
    !Number.isFinite(Date.parse(orden.createdAt)) ||
    typeof orden.orderStatus !== "string" ||
    typeof orden.paymentStatus !== "string" ||
    typeof orden.deliveryStatus !== "string" ||
    typeof token !== "string" ||
    token.length < 24
  ) {
    throw new Error("El servidor no devolvió un pedido completo y válido. Reintenta con los mismos datos.");
  }

  if (
    orden.customerName !== solicitud.customerName ||
    orden.paymentMethod !== solicitud.paymentMethod ||
    !["Transferencia", "Link de pago", "Efectivo"].includes(orden.paymentMethod)
  ) {
    throw new Error("Los datos del pedido devueltos por el servidor no coinciden con la solicitud.");
  }

  const productos = orden.items.map(item => {
    if (
      !item ||
      typeof item.name !== "string" ||
      !item.name.trim() ||
      typeof item.unitPrice !== "number" ||
      !Number.isFinite(item.unitPrice) ||
      item.unitPrice < 0 ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1
    ) {
      throw new Error("El detalle de productos devuelto por el servidor no es válido.");
    }

    return {
      nombre: item.name,
      precio: item.unitPrice,
      cantidad: item.quantity
    };
  });

  if (productos.length === 0) {
    throw new Error("El pedido devuelto por el servidor no contiene productos.");
  }

  const solicitados = agregarCantidades(solicitud.items);
  const recibidos = agregarCantidades(productos.map(item => ({
    name: item.nombre,
    quantity: item.cantidad
  })));
  if (
    solicitados.size !== recibidos.size ||
    Array.from(solicitados).some(([nombre, cantidad]) => recibidos.get(nombre) !== cantidad)
  ) {
    throw new Error("Los productos devueltos por el servidor no coinciden con tu carrito.");
  }

  const subtotalCalculado = productos.reduce((total, item) =>
    total + centavosValidos(item.precio, "unitario") * item.cantidad, 0);
  const subtotal = centavosValidos(orden.subtotal, "subtotal");
  const descuento = centavosValidos(orden.discount, "descuento");
  const total = centavosValidos(orden.total, "total");
  const cantidadTotal = productos.reduce((cantidad, item) => cantidad + item.cantidad, 0);
  const tasaDescuento = cantidadTotal >= 6 ? 0.10 : cantidadTotal >= 3 ? 0.05 : 0;
  const descuentoEsperado = Math.round(subtotalCalculado * tasaDescuento);

  if (
    subtotal !== subtotalCalculado ||
    descuento !== descuentoEsperado ||
    total !== subtotal - descuento
  ) {
    throw new Error("Los importes del pedido devuelto por el servidor no coinciden.");
  }

  const fechaISO = new Date(orden.createdAt).toISOString();
  const fecha = new Date(fechaISO).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });

  return {
    folio: orden.folio,
    nombreCliente: orden.customerName,
    metodoPago: orden.paymentMethod,
    productos,
    subtotal: subtotal / 100,
    descuentoMonto: descuento / 100,
    totalFinal: total / 100,
    fecha,
    fechaISO,
    estado: orden.orderStatus,
    estadoPedido: orden.orderStatus,
    estadoPago: orden.paymentStatus,
    estadoEntrega: orden.deliveryStatus,
    paymentStatus: orden.paymentStatus,
    deliveryStatus: orden.deliveryStatus
  };
}

async function pagar() {
  if (pagando) return;

  const estadoCompra = document.getElementById("estado-compra");

  const mostrarEstado = mensaje => {
    if (estadoCompra) {
      estadoCompra.textContent = mensaje;
      estadoCompra.classList.add("visible");
    }
  };

  if (carrito.length === 0) {
    mostrarEstado("Tu carrito está vacío.");
    return;
  }

  const metodoPago = localStorage.getItem("metodoPago");

  if (!metodoPago) {
    mostrarEstado("Selecciona un método de pago.");
    document.querySelector(".metodo-pago")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  const metodosPermitidos = [
    "Transferencia",
    "Link de pago",
    "Efectivo"
  ];

  if (!metodosPermitidos.includes(metodoPago)) {
    mostrarEstado("El método de pago seleccionado no es válido.");
    return;
  }

  const campoNombre = document.getElementById("nombre-cliente");
  const nombreGuardado = localStorage.getItem("nombreCliente") || "";
  let nombreCliente = (campoNombre?.value || nombreGuardado).trim();

  if (!nombreCliente) {
    mostrarEstado("Ingresa tu nombre antes de confirmar.");
    campoNombre?.focus();
    return;
  }

  nombreCliente = nombreCliente.slice(0, 80);
  let carritoOriginal = carrito.map(item => ({ ...item }));
  let datosAnteriores = null;
  let overlay = null;
  let pedidoRemoto = null;
  let pedido;
  let urlWhatsApp;

  pagando = true;
  try {
    bloquearEdicionCarrito(true);
    mostrarCarrito();
    overlay = mostrarOverlay();

    const catalogo = window.littlefinCatalogReady
      ? await window.littlefinCatalogReady
      : null;
    if (
      window.littlefinFirebaseConfigured &&
      (!catalogo || window.littlefinCatalogLoadError)
    ) {
      throw new Error("No se pudo validar el catálogo actualizado. Recarga la página para volver a intentar.");
    }
    carritoOriginal = carrito.map(item => ({ ...item }));
    if (carrito.some(item => item.disponible === false)) {
      throw new Error("Retira los productos no disponibles antes de continuar.");
    }

    const productos = carrito.map(item => {
      const nombre = typeof item.nombre === "string" ? item.nombre.trim().slice(0, 120) : "";
      const precio = Number(item.precio);
      const cantidad = Number.isInteger(item.cantidad) && item.cantidad > 0
        ? item.cantidad
        : 1;

      if (!nombre || !Number.isFinite(precio) || precio < 0) {
        throw new Error("El carrito contiene un producto o precio inválido.");
      }

      return { nombre, precio, cantidad };
    });

    const items = Array.from(agregarCantidades(productos.map(item => ({
      name: item.nombre,
      quantity: item.cantidad
    }))), ([name, quantity]) => ({ name, quantity }));

    if (items.length === 0) {
      throw new Error("No hay productos válidos en el carrito.");
    }

    if (!window.littlefinFirebaseReady) {
      throw new Error("El servicio seguro de pedidos no está configurado.");
    }

    const client = await window.littlefinFirebaseReady;
    if (!client || typeof client.call !== "function") {
      throw new Error("El servicio seguro de pedidos no está disponible.");
    }

    localStorage.setItem("nombreCliente", nombreCliente);
    const solicitudPedido = {
      customerName: nombreCliente,
      paymentMethod: metodoPago,
      items
    };
    const solicitud = await obtenerSolicitudCheckout(solicitudPedido);
    const resultado = await client.call("createOrder", {
      ...solicitudPedido,
      requestId: solicitud.requestId
    });

    pedido = validarPedidoRemoto(resultado, solicitudPedido);
    pedidoRemoto = pedido;

    const urlSeguimiento = new URL("/gracias", window.location.origin);
    urlSeguimiento.searchParams.set("folio", pedido.folio);
    urlSeguimiento.hash = new URLSearchParams({
      token: resultado.trackingToken
    }).toString();

    const mensaje = generarMensajePedido({
      idPedido: pedido.folio,
      fecha: pedido.fecha,
      nombreCliente: pedido.nombreCliente,
      metodoPago: pedido.metodoPago,
      subtotal: pedido.subtotal,
      descuentoMonto: pedido.descuentoMonto,
      totalFinal: pedido.totalFinal,
      productos: pedido.productos,
      estadoPedido: pedido.estadoPedido,
      estadoPago: pedido.estadoPago,
      estadoEntrega: pedido.estadoEntrega,
      urlSeguimiento: urlSeguimiento.toString()
    });

    if (!mensaje.trim()) {
      throw new Error("No se pudo preparar el ticket del pedido.");
    }

    datosAnteriores = guardarPedidoVerificado(pedido);
    urlWhatsApp = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`;
    limpiarCarritoVerificado(pedido.folio);
    carrito = [];
    localStorage.removeItem(CHECKOUT_REQUEST_STORAGE_KEY);
    if (tieneCheckoutPendiente()) {
      throw new Error("No se pudo cerrar el intento de pedido después de guardarlo.");
    }
    mostrarCarrito();
    actualizarContador();

  } catch (error) {
    carrito = carritoOriginal;

    if (datosAnteriores) {
      const erroresRestauracion = restaurarDatosStorage(datosAnteriores);
      if (erroresRestauracion.length > 0) {
        console.error("No se pudo restaurar por completo el pedido y el carrito:", erroresRestauracion);
      }
    }

    pagando = false;
    bloquearEdicionCarrito(tieneCheckoutPendiente());
    mostrarCarrito();
    actualizarContador();
    console.error("Error al preparar el pedido:", error?.code || "unknown");
    overlay?.remove();
    mostrarEstado(pedidoRemoto
      ? `El servidor generó el pedido ${pedidoRemoto.folio}, pero no se completó el guardado local. Reintenta sin cambiar los datos del carrito.`
      : `No se pudo preparar el pedido: ${error.message}`);
    return;
  }

  setTimeout(() => {
    const contenido = overlay.querySelector(".contenido-overlay");

    if (contenido) {
      contenido.innerHTML = `
        <div style="font-size:50px;">✅</div>
        <div>¡Tu ticket está listo!</div>
        <small>Abriendo WhatsApp...</small>
      `;
    }
  }, 900);

  setTimeout(() => {
    window.location.href = urlWhatsApp;
  }, 1600);
}

/* ================= REGRESO A LA PÁGINA ================= */

window.addEventListener("pageshow", () => {
  document.getElementById("overlay-proceso")?.remove();

  pagando = false;

  carrito = cargarCarritoSeguro();

  mostrarCarrito();
  actualizarContador();
  restaurarMetodoPago();

  const campoNombre = document.getElementById("nombre-cliente");
  if (campoNombre) {
    campoNombre.value = localStorage.getItem("nombreCliente") || "";
  }
  bloquearEdicionCarrito();
});

/* ================= BUSCADOR ================= */

const buscador = document.getElementById("buscador");

if (buscador) {
  buscador.addEventListener("keyup", () => {
    const texto = buscador.value.toLowerCase();

    document.querySelectorAll(".card").forEach(card => {
      const contenido = card.textContent.toLowerCase();

      card.style.display = contenido.includes(texto)
        ? "block"
        : "none";
    });
  });
}

/* ================= VISIBILIDAD ================= */

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    if (!pagando) {
      document.getElementById("overlay-proceso")?.remove();
    }
    bloquearEdicionCarrito(pagando || tieneCheckoutPendiente());
  }
});

/* ================= NOTIFICACIONES ================= */

function mostrarToast(texto) {
  const toast = document.createElement("div");

  toast.textContent = texto;

  toast.style.position = "fixed";
  toast.style.bottom = "20px";
  toast.style.right = "20px";
  toast.style.background =
    "linear-gradient(135deg, #22c55e, #4ade80)";
  toast.style.color = "white";
  toast.style.padding = "12px 20px";
  toast.style.borderRadius = "10px";
  toast.style.zIndex = "999";
  toast.style.fontWeight = "600";
  toast.style.boxShadow =
    "0 8px 20px rgba(34,197,94,0.35)";

  if (!document.getElementById("estilos-toast")) {
    const style = document.createElement("style");
    style.id = "estilos-toast";

    style.textContent = `
      @keyframes slideIn {
        from {
          transform: translateX(400px);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }

      @keyframes slideOut {
        from {
          transform: translateX(0);
          opacity: 1;
        }
        to {
          transform: translateX(400px);
          opacity: 0;
        }
      }
    `;

    document.head.appendChild(style);
  }

  toast.style.animation = "slideIn 0.3s ease-out";

  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "slideOut 0.3s ease-out";

    setTimeout(() => toast.remove(), 300);
  }, 2000);
}

/* ================= INICIALIZACIÓN ================= */

actualizarContador();
mostrarCarrito();
restaurarMetodoPago();

const campoNombre = document.getElementById("nombre-cliente");
if (campoNombre) {
  campoNombre.value = localStorage.getItem("nombreCliente") || "";
}

/* ================= SERVICE WORKER ================= */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js")
      .catch(error => {
        console.error(
          "Error al registrar Service Worker:",
          error
        );
      });
  });
}
