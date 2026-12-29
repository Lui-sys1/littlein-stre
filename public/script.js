
let carrito = JSON.parse(localStorage.getItem("carrito")) || [];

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

/* ================= AGREGAR ================= */

function agregarCarrito(nombre, precio) {
  carrito.push({
    nombre,
    precio: Number(precio)
  });

  guardarCarrito();
  actualizarContador();
  mostrarToast("Producto agregado 🛒");
}

/* ================= CONTADOR ================= */

function actualizarContador() {
  const contador =
    document.getElementById("contador") ||
    document.getElementById("cart-count");

  if (!contador) return;

  contador.textContent = carrito.length;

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

  if (!lista) return;

  lista.innerHTML = "";

  let subtotal = 0;

  carrito.forEach((item, index) => {
    const precio = Number(item.precio) || 0;
    subtotal += precio;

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
            ${formatearMoneda(precio)}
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

  const descuento = carrito.length >= 6
    ? 0.10
    : carrito.length >= 3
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
    cantidad.textContent = `${carrito.length} productos`;
  }

  const btnPagar = document.querySelector(".btn-pagar");

  if (btnPagar) {
    btnPagar.textContent =
      `🔒 Finalizar compra • ${formatearMoneda(totalFinal)}`;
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
  carrito = [];

  guardarCarrito();
  mostrarCarrito();
  actualizarContador();
}

/* ================= GENERAR ID ================= */

function generarID() {
  return "LF-" + Math.floor(10000 + Math.random() * 90000);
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
  const subtotal = carrito.reduce(
    (acumulado, item) =>
      acumulado + (Number(item.precio) || 0),
    0
  );

  const descuento = carrito.length >= 6
    ? 0.10
    : carrito.length >= 3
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
    totalFinal
  } = datos;

  let mensaje = "";

  // ENCABEZADO
  mensaje += "╭━━━━━━━━━━━━━━━━━━━━━━╮\n";
  mensaje += "       LITTLEFIN STREAM\n";
  mensaje += "       TICKET DE PEDIDO\n";
  mensaje += "╰━━━━━━━━━━━━━━━━━━━━━━╯\n\n";

  // IDENTIFICACIÓN
  mensaje += " *PEDIDO GENERADO*\n";
  mensaje += `  Folio: *${idPedido}*\n`;
  mensaje += `  Fecha: ${fecha}\n\n`;

  // CLIENTE
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *DATOS DEL CLIENTE*\n";
  mensaje += `${nombreCliente}\n\n`;

  // PRODUCTOS
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *DETALLE DE TU PEDIDO*\n\n";

  carrito.forEach((item, index) => {
    mensaje += `${index + 1}. *${item.nombre}*\n`;
    mensaje += `   Precio: ${formatearMoneda(item.precio)}\n\n`;
  });

  // RESUMEN
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *RESUMEN DE COMPRA*\n\n";
  mensaje += `Subtotal: ${formatearMoneda(subtotal)}\n`;
  mensaje += `Descuento: -${formatearMoneda(descuentoMonto)}\n`;
  mensaje += "──────────────────────\n";
  mensaje += ` *TOTAL A PAGAR: ${formatearMoneda(totalFinal)}*\n\n`;

  // MÉTODO DE PAGO
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *MÉTODO DE PAGO*\n";
  mensaje += `${metodoPago}\n\n`;

  if (metodoPago === "Transferencia") {
    mensaje += " *DATOS PARA TRANSFERENCIA*\n";
    mensaje += `Banco: ${CONFIG.banco}\n`;
    mensaje += `CLABE: ${CONFIG.clabe}\n\n`;
    mensaje += " Envía tu comprobante por este medio.\n";
  }

  if (metodoPago === "Link de pago") {
    mensaje += " Te compartiremos el enlace de pago por este medio.\n";
  }

  if (metodoPago === "Efectivo") {
    mensaje += " Coordina por este medio la forma de entrega y pago.\n";
  }

  // ESTADO
  mensaje += "\n━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *ESTADO: PENDIENTE DE CONFIRMACIÓN*\n";
  mensaje += "Tu pedido todavía no está confirmado.\n\n";

  // SIGUIENTES PASOS
  mensaje += " *¿QUÉ SIGUE?*\n\n";
  mensaje += " Completa tu pago según el método elegido.\n";
  mensaje += " Envía tu comprobante si corresponde.\n";
  mensaje += " Espera la confirmación de disponibilidad.\n";
  mensaje += " Recibe la confirmación de tu pedido.\n\n";

  // PIE
  mensaje += "━━━━━━━━━━━━━━━━━━━━━━\n";
  mensaje += " *SEGUIMIENTO DE TU PEDIDO*\n";
  mensaje += `${CONFIG.urlSeguimiento}\n\n`;
  mensaje += " ¡Gracias por elegir Littlefin Stream!\n";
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

  if (carrito.length === 0) {
    alert("Tu carrito está vacío.");
    return;
  }

  const metodoPago = localStorage.getItem("metodoPago");

  if (!metodoPago) {
    alert("Selecciona un método de pago.");
    return;
  }

  const metodosPermitidos = [
    "Transferencia",
    "Link de pago",
    "Efectivo"
  ];

  if (!metodosPermitidos.includes(metodoPago)) {
    alert("El método de pago seleccionado no es válido.");
    return;
  }

  let nombreCliente = localStorage.getItem("nombreCliente");

  if (!nombreCliente) {
    nombreCliente = prompt("Ingresa tu nombre:");

    if (!nombreCliente || !nombreCliente.trim()) {
      return;
    }

    nombreCliente = nombreCliente.trim();
    localStorage.setItem("nombreCliente", nombreCliente);
  }

  const idPedido = generarID();
  const fecha = obtenerFecha();

  const {
    subtotal,
    descuentoMonto,
    totalFinal
  } = calcularCompra();

  const mensaje = generarMensajePedido({
    idPedido,
    fecha,
    nombreCliente,
    metodoPago,
    subtotal,
    descuentoMonto,
    totalFinal
  });

  const url =
    `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`;

  try {
    localStorage.setItem("ultimoPedido", idPedido);

    pagando = true;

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
  // Limpiar carrito después de generar el ticket
  carrito = [];
  guardarCarrito();

  // Actualizar la interfaz
  mostrarCarrito();
  actualizarContador();

  // Abrir WhatsApp con el pedido generado
  window.location.href = url;
}, 1600);

  } catch (error) {
    console.error("Error al generar el pedido:", error);

    document.getElementById("overlay-proceso")?.remove();
    pagando = false;

    alert("No se pudo preparar tu pedido. Intenta nuevamente.");
  }
}

/* ================= REGRESO A LA PÁGINA ================= */

window.addEventListener("pageshow", () => {
  document.getElementById("overlay-proceso")?.remove();

  pagando = false;

  carrito = JSON.parse(localStorage.getItem("carrito")) || [];

  mostrarCarrito();
  actualizarContador();
  restaurarMetodoPago();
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
