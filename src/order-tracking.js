import { getFirebaseClient } from "./firebase-client.js";

const params = new URLSearchParams(window.location.search);
const hashParams = new URLSearchParams(window.location.hash.slice(1));
const folio = params.get("folio");
const trackingToken = hashParams.get("token");

const fields = {
  orderStatus: document.getElementById("estado-pedido"),
  paymentStatus: document.getElementById("estado-pago"),
  deliveryStatus: document.getElementById("estado-entrega"),
  folio: document.getElementById("folio-pedido"),
  customerName: document.getElementById("nombre-pedido"),
  paymentMethod: document.getElementById("metodo-pedido"),
  total: document.getElementById("total-pedido")
};

const availableMessage = document.getElementById("pedido-no-disponible");
const notice = document.getElementById("aviso-pedido");
const formatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN"
});

if (typeof folio === "string" && /^LF-[A-Z0-9-]{4,40}$/i.test(folio)) {
  fields.folio.textContent = folio;
}

function isValidOrder(result) {
  return result
    && typeof result === "object"
    && result.folio === folio
    && typeof result.customerName === "string"
    && typeof result.paymentMethod === "string"
    && Number.isFinite(result.total)
    && typeof result.orderStatus === "string"
    && typeof result.paymentStatus === "string"
    && typeof result.deliveryStatus === "string";
}

if (folio && trackingToken) {
  getFirebaseClient()
    .then(client => client.call("getOrderStatus", { folio, trackingToken }))
    .then(result => {
      if (!isValidOrder(result)) {
        throw new Error("The tracking response is invalid.");
      }

      fields.orderStatus.textContent = result.orderStatus;
      fields.paymentStatus.textContent = result.paymentStatus;
      fields.deliveryStatus.textContent = result.deliveryStatus;
      fields.folio.textContent = result.folio;
      fields.customerName.textContent = result.customerName;
      fields.paymentMethod.textContent = result.paymentMethod;
      fields.total.textContent = formatter.format(result.total);
      notice.textContent =
        "Este es el estado actual registrado para tu pedido. La preparación del ticket no confirma el pago.";
      availableMessage.hidden = true;
    })
    .catch(() => {
      notice.textContent =
        "No pudimos consultar el estado ahora. Enviar el mensaje por WhatsApp no confirma el pedido ni el pago.";
      if (fields.customerName.textContent === "No disponible") {
        availableMessage.hidden = false;
        availableMessage.textContent = folio
          ? `No fue posible verificar el pedido ${folio}. Revisa el folio o contáctanos por WhatsApp.`
          : "No encontramos un pedido disponible en este navegador. Vuelve al carrito para preparar uno o contáctanos por WhatsApp.";
      }
    });
} else if (!fields.folio.textContent || fields.folio.textContent === "No disponible") {
  availableMessage.hidden = false;
}
