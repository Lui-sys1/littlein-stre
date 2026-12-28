
let carrito = JSON.parse(localStorage.getItem("carrito")) || [];

/* ================= GUARDAR ================= */

function guardarCarrito() {
  localStorage.setItem("carrito", JSON.stringify(carrito));
}

/* ================= AGREGAR ================= */

function agregarCarrito(nombre, precio) {
  carrito.push({ nombre, precio: Number(precio) });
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

  if (!document.head.querySelector('style[data-pulse="true"]')) {
    const style = document.createElement("style");

    style.setAttribute("data-pulse", "true");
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

/* ================= MÉTODO DE PAGO ================= */

function actualizarMetodoPago(metodo) {
  const botones = {
    "Transferencia": "btn-transferencia",
    "Link de pago": "btn-link",
    "Efectivo": "btn-efectivo"
  };

  Object.values(botones).forEach(id => {
    document.getElementById(id)?.classList.remove("activo");
  });

  const botonSeleccionado = botones[metodo];

  if (botonSeleccionado) {
    document.getElementById(botonSeleccionado)?.classList.add("activo");
  }

  const texto = document.getElementById("metodo-seleccionado");

  if (texto) {
    texto.textContent = metodo
      ? `Método seleccionado: ${metodo}`
      : "Ningún método seleccionado";
  }
}

function seleccionarPago(metodo) {
  const metodosPermitidos = [
    "Transferencia",
    "Link de pago",
    "Efectivo"
  ];

  if (!metodosPermitidos.includes(metodo)) return;

  localStorage.setItem("metodoPago", metodo);
  actualizarMetodoPago(metodo);
}

/* ================= RESTAURAR MÉTODO ================= */

function restaurarMetodoPago() {
  const metodoGuardado = localStorage.getItem("metodoPago");

  actualizarMetodoPago(metodoGuardado);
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

          <h4></h4>
          <strong>${precio.toLocaleString("es-MX", {
            style: "currency",
            currency: "MXN"
          })}</strong>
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

    // Insertar el nombre como texto para evitar interpretar HTML.
    div.querySelector("h4").textContent = item.nombre;

    lista.appendChild(div);
  });

  let descuento = 0;

  if (carrito.length >= 6) {
    descuento = 0.10;
  } else if (carrito.length >= 3) {
    descuento = 0.05;
  }

  const descuentoMonto = subtotal * descuento;
  const totalFinal = subtotal - descuentoMonto;

  if (subtotalTexto) {
    subtotalTexto.textContent = `$${subtotal.toFixed(2)}`;
  }

  if (descuentoTexto) {
    descuentoTexto.textContent = `-$${descuentoMonto.toFixed(2)}`;
  }

  if (totalTexto) {
    totalTexto.textContent = `$${totalFinal.toFixed(2)}`;
  }

  const cantidadProductos =
    document.getElementById("cantidad-productos");

  if (cantidadProductos) {
    cantidadProductos.textContent =
      `${carrito.length} productos`;
  }

  const btnPagar = document.querySelector(".btn-pagar");

  if (btnPagar) {
    btnPagar.textContent =
      `Finalizar compra • $${totalFinal.toFixed(2)}`;
  }
}

/* ================= ELIMINAR ================= */

function eliminarProducto(index) {
  carrito.splice(index, 1);

  guardarCarrito();
  mostrarCarrito();
  actualizarContador();
}

/* ================= VACIAR ================= */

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
  return new Date().toLocaleDateString("es-MX");
}

/* ================= CALCULAR TOTAL ================= */

function calcularCompra() {
  const subtotal = carrito.reduce(
    (acumulado, item) => acumulado + (Number(item.precio) || 0),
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

/* ================= GENERAR MENSAJE ================= */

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

  let mensaje = "🧾 *Nuevo Pedido - Littlefin Stream*\n\n";

  mensaje += `📦 *ID de pedido:* ${idPedido}\n`;
  mensaje += `📅 *Fecha:* ${fecha}\n\n`;
  mensaje += `👤 *Cliente:*\n${nombreCliente}\n\n`;

  mensaje += "🛒 *Productos:*\n";

  carrito.forEach(item => {
    mensaje += `• ${item.nombre} - $${Number(item.precio).toFixed(2)}\n`;
  });

  mensaje += `\n💰 Subtotal: $${subtotal.toFixed(2)}`;
  mensaje += `\nDescuento: -$${descuentoMonto.toFixed(2)}`;
  mensaje += `\nTotal: *$${totalFinal.toFixed(2)}*`;

  mensaje += `\n\n💳 Método de pago: ${metodoPago}`;

  if (metodoPago === "Transferencia") {
    mensaje += "\n\n🏦 *Datos para transferencia:*";
    mensaje += "\nBanco: BBVA";
    mensaje += "\nCLABE: 012180 01576131777 3";
    mensaje += "\n\n📸 *Envía tu comprobante por este medio*";
  }

  mensaje += "\n\n📌 ¿Me confirmas disponibilidad?";
  mensaje += "\n\n🌐 https://www.littlefinstream.com/gracias.html";
  mensaje += "\n\n🙏 Gracias por tu pedido";

  return mensaje;
}

/* ================= OVERLAY ================= */

function mostrarOverlay() {
  const anterior = document.getElementById("overlay-proceso");

  if (anterior) anterior.remove();

  const overlay = document.createElement("div");
  overlay.id = "overlay-proceso";

  overlay.innerHTML = `
    <div class="contenido-overlay">
      <div class="texto-overlay">Procesando pedido...</div>
      <div class="loader"></div>
    </div>
  `;

  const style = document.createElement("style");

  style.textContent = `
    #overlay-proceso {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      background: rgba(0,0,0,0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      z-index: 9999;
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
      width: 40px;
      height: 40px;
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
  `;

  if (!document.getElementById("estilos-overlay")) {
    style.id = "estilos-overlay";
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
    alert("Carrito vacío");
    return;
  }

  const metodoPago = localStorage.getItem("metodoPago");

  if (!metodoPago) {
    alert("Selecciona un método de pago");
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

  // WhatsApp debe recibir el texto codificado en UTF-8.
  const url = `https://wa.me/5212201467666?text=${encodeURIComponent(mensaje)}`;

  pagando = true;

  try {
    localStorage.setItem("ultimoPedido", idPedido);

    const overlay = mostrarOverlay();

    setTimeout(() => {
      const contenido = overlay.querySelector(".contenido-overlay");

      if (contenido) {
        contenido.innerHTML = `
          <div style="font-size:50px;">✅</div>
          <div>Pedido preparado</div>
        `;
      }
    }, 1500);

    setTimeout(() => {
      // No vaciar el carrito antes de confirmar que se abrió WhatsApp.
      try {
        window.location.href = url;
      } catch (error) {
        console.error("Error al abrir WhatsApp:", error);
        overlay.remove();
        pagando = false;
        alert("No fue posible abrir WhatsApp. Intenta nuevamente.");
      }
    }, 2600);

  } catch (error) {
    console.error("Error al preparar el pedido:", error);

    document.getElementById("overlay-proceso")?.remove();
    pagando = false;

    alert("Ocurrió un error al preparar tu pedido. Intenta nuevamente.");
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

      card.style.display =
        contenido.includes(texto) ? "block" : "none";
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

/* ================= TOAST ================= */

function mostrarToast(texto) {
  const toast = document.createElement("div");

  toast.textContent = texto;

  toast.style.position = "fixed";
  toast.style.bottom = "20px";
  toast.style.right = "20px";
  toast.style.background = "linear-gradient(135deg, #22c55e, #4ade80)";
  toast.style.color = "white";
  toast.style.padding = "12px 20px";
  toast.style.borderRadius = "10px";
  toast.style.zIndex = "999";
  toast.style.fontWeight = "600";
  toast.style.boxShadow = "0 8px 20px rgba(34,197,94,0.35)";
  toast.style.animation = "slideIn 0.3s ease-out";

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
        console.error("Error al registrar Service Worker:", error);
      });
  });
}
