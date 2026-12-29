import { getFirebaseClient, isFirebaseConfigured } from "./firebase-client.js";

const productButtons = Array.from(
  document.querySelectorAll('.card button[onclick^="agregarCarrito("]')
);
const originalLabels = new WeakMap(
  productButtons.map(button => [button, button.textContent.trim()])
);
const catalogConfigured = isFirebaseConfigured();

window.littlefinFirebaseConfigured = catalogConfigured;
window.littlefinFirebaseReady = getFirebaseClient()
  .catch(() => null);

if (catalogConfigured) {
  productButtons.forEach(button => {
    button.disabled = true;
  });
}

window.littlefinCatalogReady = window.littlefinFirebaseReady
  .then(async client => {
    if (!catalogConfigured) return null;
    if (!client) throw new Error("Firebase client initialization failed.");

    const response = await client.call("getStoreCatalog", {});
    if (!response || !Array.isArray(response.products)) {
      throw new Error("The storefront catalog response is invalid.");
    }

    const catalog = new Map();
    response.products.forEach(product => {
      if (
        !product ||
        typeof product.name !== "string" ||
        !product.name.trim() ||
        !Number.isSafeInteger(product.price) ||
        product.price < 1 ||
        typeof product.active !== "boolean" ||
        catalog.has(product.name)
      ) {
        throw new Error("The storefront catalog response is invalid.");
      }
      catalog.set(product.name, {
        price: product.price,
        active: product.active
      });
    });

    if (productButtons.length > 0 && catalog.size !== 34) {
      throw new Error("The storefront catalog is incomplete.");
    }

    window.littlefinCatalog = catalog;
    window.littlefinCatalogLoadError = false;

    document.documentElement.classList.remove("catalog-loading");

    productButtons.forEach(button => {
      const expression = button.getAttribute("onclick") || "";
      const match = expression.match(/^agregarCarrito\('([^']+)'\s*,\s*\d+(?:\.\d+)?\s*\)$/);
      const product = match && catalog.get(match[1]);
      const card = button.closest(".card");

      if (!product || !card) {
        button.disabled = true;
        throw new Error("A storefront button is missing from the server catalog.");
      }

      const price = card.querySelector(".price");
      if (price) {
        price.textContent = `$${product.price.toLocaleString("es-MX")}`;
      }

      if (!product.active) {
        button.disabled = true;
        button.textContent = "Temporalmente no disponible";
        button.setAttribute("aria-label", `${match[1]}: temporalmente no disponible`);
      } else {
        button.disabled = false;
        button.textContent = originalLabels.get(button);
      }
    });

    if (typeof window.actualizarPreciosCarrito === "function") {
      window.actualizarPreciosCarrito(catalog);
    }

    return catalog;
  })
  .catch(error => {
    window.littlefinCatalogLoadError = true;
    productButtons.forEach(button => {
      button.disabled = true;
    });
    window.mostrarCarrito?.();
    window.mostrarToast?.(
      "No se pudo validar el catálogo actualizado. Recarga la página para volver a intentar."
    );
    console.error("No se pudo cargar el catálogo de la tienda:", error?.message || "unknown");
    return null;
  });
