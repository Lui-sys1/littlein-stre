const defaultPaymentMethods = [
  { id: "transferencia", name: "Transferencia", description: "Transferencia bancaria", active: true },
  { id: "link", name: "Link de pago", description: "Paga con tarjeta o transferencia", active: true },
  { id: "efectivo", name: "Efectivo", description: "Pago en efectivo acordado", active: true }
];

function renderPaymentMethods(methods) {
  const container = document.querySelector("#payment-methods");
  if (!container) return;
  window.littlefinPaymentMethods = methods;
  const saved = localStorage.getItem("metodoPago");
  container.innerHTML = methods.filter((method) => method.active).map((method) => `
    <button type="button" class="opcion-pago ${saved === method.name ? "activo" : ""}" data-payment-name="${method.name}">
      <span class="radio"></span><div class="info-pago"><strong>${method.name}</strong><small>${method.description || ""}</small></div>
    </button>`).join("");
  container.querySelectorAll("[data-payment-name]").forEach((button) => button.addEventListener("click", () => seleccionarPago(button.dataset.paymentName)));
  const selected = document.querySelector("#metodo-seleccionado");
  if (selected) selected.textContent = saved ? `Método seleccionado: ${saved}` : "Ningún método seleccionado";
}

async function loadPaymentMethods() {
  const baseUrl = window.LITTLEFIN_API_URL?.replace(/\/$/, "");
  if (!baseUrl) return renderPaymentMethods(defaultPaymentMethods);
  try {
    const response = await fetch(`${baseUrl}/api/payment-methods?active=true`);
    if (!response.ok) throw new Error("API unavailable");
    renderPaymentMethods(await response.json());
  } catch (_) { renderPaymentMethods(defaultPaymentMethods); }
}
loadPaymentMethods();
