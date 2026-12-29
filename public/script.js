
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

  const folios = historial.map(item => item?.folio);
  if (pendienteAnterior?.folio) folios.push(pendienteAnterior.folio);
  if (datosAnteriores.ultimoPedido) folios.push(datosAnteriores.ultimoPedido);

  if (folios.includes(pedido.folio)) {
    throw new Error(`El folio ${pedido.folio} ya existe en el almacenamiento local.`);
  }

  const historialNuevo = [...historial, pedido];
  const historialSerializado = JSON.stringify(historialNuevo);
  const pedidoSerializado = JSON.stringify(pedido);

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
  const nombreSeguro = typeof nombre === "string" ? nombre.trim().slice(0, 120) : "";
  const precioSeguro = Number(precio);

  if (!nombreSeguro || !Number.isFinite(precioSeguro) || precioSeguro < 0) {
    mostrarToast("No se pudo agregar el producto");
    return;
  }

  const carritoAnterior = carrito.map(item => ({ ...item }));
  carrito.push({
    nombre: nombreSeguro,
    precio: precioSeguro,
    cantidad: 1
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
      btnPagar.disabled = false;
      btnPagar.textContent = `🔒 Finalizar compra • ${formatearMoneda(totalFinal)}`;
    }
    if (btnVaciar) btnVaciar.disabled = false;
  }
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
  carrito.splice(index, 1);

  guardarCarrito();
  mostrarCarrito();
  actualizarContador();
}

/* ================= VACIAR CARRITO ================= */

function vaciarCarrito() {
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
    productos = []
  } = datos;

  let mensaje = "";

  // ENCABEZADO
  mensaje += "╭━━━━━━━━━━━━━━━━━━━━━━╮\n";
  mensaje += "       🛍️ LITTLEFIN STREAM\n";
  mensaje += "       🎟️ TICKET DE PEDIDO\n";
  mensaje += "╰━━━━━━━━━━━━━━━━━━━━━━╯\n\n";

  // IDENTIFICACIÓN
  mensaje += " *📋 PEDIDO GENERADO*\n";
  mensaje += `  🔖 Folio: *${idPedido}*\n`;
  mensaje += `  📅 Fecha: ${fecha}\n\n`;

  // CLIENTE
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *👤 DATOS DEL CLIENTE*\n";
  mensaje += `${nombreCliente}\n\n`;

  // PRODUCTOS
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *🧾 DETALLE DE TU PEDIDO*\n\n";

  productos.forEach((item, index) => {
    const cantidad = Number.isInteger(item.cantidad) && item.cantidad > 0
      ? item.cantidad
      : 1;
    const precioUnitario = Number(item.precio);

    mensaje += `${index + 1}. *${item.nombre}*\n`;
    mensaje += `   Precio unitario: ${formatearMoneda(precioUnitario)}\n`;
    mensaje += `   Cantidad: ${cantidad}\n`;
    mensaje += `   Precio: ${formatearMoneda(precioUnitario * cantidad)}\n\n`;
  });

  // RESUMEN
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *💰 RESUMEN DE COMPRA*\n\n";
  mensaje += `💵 Subtotal: ${formatearMoneda(subtotal)}\n`;
  mensaje += `🏷️ Descuento: -${formatearMoneda(descuentoMonto)}\n`;
  mensaje += "──────────────────────\n";
  mensaje += ` *💰 TOTAL A PAGAR: ${formatearMoneda(totalFinal)}*\n\n`;

  // MÉTODO DE PAGO
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *💳 MÉTODO DE PAGO*\n";
  mensaje += `${metodoPago}\n\n`;

  if (metodoPago === "Transferencia") {
    mensaje += " *🏦 DATOS PARA TRANSFERENCIA*\n";
    mensaje += `Banco: ${CONFIG.banco}\n`;
    mensaje += `CLABE: ${CONFIG.clabe}\n\n`;
    mensaje += " 📩 Envía tu comprobante por este medio.\n";
  }

  if (metodoPago === "Link de pago") {
    mensaje += " 🔗 Te compartiremos el enlace de pago por este medio.\n";
  }

  if (metodoPago === "Efectivo") {
    mensaje += " 💵 Coordina por este medio la forma de entrega y pago.\n";
  }

  // ESTADO
  mensaje += "\n━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *📌 ESTADO: PENDIENTE DE CONFIRMACIÓN*\n";
  mensaje += "Tu pedido todavía no está confirmado.\n\n";

  // SIGUIENTES PASOS
  mensaje += " *¿QUÉ SIGUE?*\n\n";
  mensaje += " Completa tu pago según el método elegido.\n";
  mensaje += " Envía tu comprobante si corresponde.\n";
  mensaje += " Espera la confirmación de disponibilidad.\n";
  mensaje += " Recibe la confirmación de tu pedido.\n\n";

  // PIE
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *🔎 SEGUIMIENTO DE TU PEDIDO*\n";
  mensaje += `${CONFIG.urlSeguimiento}\n\n`;
  mensaje += " 🙏 ¡Gracias por elegir Littlefin Stream!\n";
  mensaje += " Tu entretenimiento comienza aquí.";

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

function pagar() {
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
  const carritoOriginal = carrito.map(item => ({ ...item }));
  let datosAnteriores = null;
  let pedido;
  let mensaje;
  let url;

  pagando = true;
  try {
    localStorage.setItem("nombreCliente", nombreCliente);

    const idPedido = generarID();
    const fecha = obtenerFecha();
    const productos = carrito.map(item => ({
      nombre: String(item.nombre).trim().slice(0, 120),
      precio: Number(item.precio),
      cantidad: Number.isInteger(item.cantidad) && item.cantidad > 0 ? item.cantidad : 1
    })).filter(item =>
      item.nombre &&
      Number.isFinite(item.precio) &&
      item.precio >= 0
    );

    if (productos.length === 0) {
      throw new Error("No hay productos válidos en el carrito.");
    }

    const productosSnapshot = productos.map(item => ({ ...item }));
    const { subtotal, descuentoMonto, totalFinal } = calcularCompra();

    pedido = {
      folio: idPedido,
      nombreCliente,
      metodoPago,
      productos: productosSnapshot,
      subtotal,
      descuentoMonto,
      totalFinal,
      fecha,
      fechaISO: new Date().toISOString(),
      estado: "PENDIENTE DE CONFIRMACIÓN"
    };

    datosAnteriores = guardarPedidoVerificado(pedido);

    mensaje = generarMensajePedido({
      idPedido,
      fecha,
      nombreCliente,
      metodoPago,
      subtotal,
      descuentoMonto,
      totalFinal,
      productos: productosSnapshot
    });

    url = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`;

    limpiarCarritoVerificado(idPedido);
    carrito = [];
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

    mostrarCarrito();
    actualizarContador();
    console.error("Error al preparar el pedido:", error);
    document.getElementById("overlay-proceso")?.remove();
    pagando = false;
    mostrarEstado(`No se pudo guardar o preparar tu pedido: ${error.message}`);
    return;
  }

  const overlay = mostrarOverlay();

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
    window.location.href = url;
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
    document.getElementById("overlay-proceso")?.remove();
    pagando = false;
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
